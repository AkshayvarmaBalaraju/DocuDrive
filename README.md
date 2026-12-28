# DocuDrive | MERN edition

Students receive multiple copies of notes and circulars through class chats. Dates can get lost in the files. DocuDrive keeps one copy per library and turns dates found in PDFs into editable calendar suggestions.

This edition reuses the React interface, design and workflow of an earlier personal DocuDrive project. The Express backend, MongoDB storage, JavaScript date processing and test suite were built for this version with AI assistance. No previous accounts or documents are included.

## Run locally

Install Node.js 24 or 26 and npm. From this folder run

```sh
npm ci
npm start
```

Open http://127.0.0.1:3100 and create a student account. Stop with Ctrl+C. On Windows you can also double-click Start.cmd. The first install and first database launch need internet. The local MongoDB binary download on Windows can be about 882 MB. Allow several minutes and room for extraction.

By default mongodb-memory-server-core launches a real local mongod with a persistent data/mongo directory. Set MONGODB_URI before starting to use your own MongoDB instance instead. The database name is docudrive. Keep credentials outside Git. PDF bytes remain in data/uploads on the server. Back up both stores together. PORT overrides 3100. Run npm run build after editing the interface.

## Try it

1. Upload a text PDF containing “Semester exam 22/04/2027 at 10:00 AM”. Keep scanning enabled. Check the suggested title and date, then confirm. Open Calendar and select April 22. Manual entries work without PDFs.
2. Create a shared workspace and copy its code. In a private browser window register a second student and join with the code. Upload a PDF there. The administrator reviews dates for the group. Members can read files and delete their own uploads. Admins can remove members.
3. Search, open or download documents, rescan dates, edit calendar entries, or change the default view and theme. Removing a PDF removes linked events.

![Date review](screenshots/review.png)
![Overview](screenshots/overview.png)

## How it works

- React in app.jsx renders forms, navigation, calendar and countdowns. esbuild bundles it, and Tailwind builds the styles. The browser refreshes state after writes and every 30 seconds.
- Node.js runs JavaScript on the server. Express in server.js routes HTTP requests, checks the custom write header, and builds GET /api/state for the signed-in student.
- auth.js hashes passwords with salted scrypt. An HTTP-only cookie identifies a short-lived session. The browser never chooses the authenticated user ID.
- db.js connects to MongoDB and creates indexes. Users, sessions, rooms, documents and manual events have separate collections. Confirmed PDF events live inside their document so one update can apply a review.
- documents.js checks membership, size and file type. Multer reads the upload. SHA-256 identifies duplicates. dates.js reads PDF text with pdf-parse and matches date patterns. It validates dates by converting them back to ISO and comparing the day.
- POST /upload returns an ID and count. React reads pending suggestions from state. POST /api/review saves only selected entries and clears the pending list. The calendar displays confirmed entries alongside manual ones.

## Verification

Run npm test for isolated MongoDB integration tests and parser tests. Run npm run demo with Google Chrome installed to reproduce both screenshots using a generated PDF and test account. Both commands use disposable databases independent of MONGODB_URI.

## AI assistance and checks

ChatGPT operated the Code0 extension in VS Code for design and testing advice and implemented the changes. Code0 was used in chat mode. These checks were run by the coding assistant and should also be repeated by the developer.

| Activity | Code0 input and implementation decision | Verification and outcome |
|---|---|---|
| Duplicate files | Reviewed the proposed hash and library index. Kept a unique compound key on scope and digest. | Uploading identical bytes twice in one library returned 409. The same PDF in a room succeeded. |
| Concurrent confirmation | Asked for a conditional update and concurrent test. Adapted the suggestion to compare the actual pending array instead of using an upsert or boolean. | Two parallel requests produced one success and one conflict. Only one event was saved. |
| Workspace access | Asked for negative tests for removed members. Checked a real PDF URL using the removed member’s active session. | Download returned 403 and the shared event disappeared from state. |
| Date validation | Asked about zero, missing month and malformed date inputs. Added impossible dates and leap years to the test cases. | Invalid values were skipped, a valid leap date and afternoon time were parsed. |

## Known limits

This local demo supports searchable PDFs up to 100 MB and 1 GB per uploader. No OCR for image-only scans. Dates need a four-digit year. Numeric dates use day-first or ISO order. Times use IST. Context labels are heuristic and complex timetables may need manual correction. Review is capped at 100 suggestions per scan. Notifications are in-app. Preferences stay in that browser. Large PDFs use memory. File and database writes are not one transaction, so an interrupted write may require reconciliation. This demo is intended for local use.
