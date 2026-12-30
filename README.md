# DocuDrive

DocuDrive turns college circulars and scanned timetables into calendar events. Students can keep PDFs private or share them with a classroom. A reviewer chooses which dates belong on the calendar.

## Try it on Windows

1. Install Python 3.12–3.14 and download or clone this repository.
2. Extract the ZIP if needed. Double-click **Start.cmd** in the project folder. The first run needs internet access to install Python packages.
3. Open [DocuDrive](http://127.0.0.1:8765) and create a student account. Leave the terminal open while using the app. Press Ctrl+C to stop it.

The compiled React frontend, fonts and English OCR model are included. After setup, the app runs offline on the same computer. For a classroom demo, use a second browser profile to join a workspace with its invite code.

## Plan a study day

The Overview puts the focus timer beside your private task list, with the calendar and schedule below. Select a date to plan tasks or review a previous day. You can copy unfinished tasks to today without changing the original day's progress.

Choose 15, 25 or 45 minutes, or enter a custom duration from 10 to 180 whole minutes. Pause, resume or reset a session, then choose a five-minute break. Only completed focus sessions count toward the daily total. Tasks are saved in SQLite. Timer state and focus minutes stay in the current browser for each account.

## From PDF to calendar

- Upload a PDF up to 100 MB with scanning enabled. The storage quota is 1 GB per uploader.
- PyMuPDF reads embedded text. For eligible image pages it uses Tesseract OCR locally.
- The Python parser proposes dates and times. For example, “Closed on 25th and 26th December 2026 for Christmas and Boxing Day” yields two dates.
- Edit the suggestions, deselect unrelated exam days and select **Confirm & Add**. Workspace administrators review shared dates. Only confirmed entries appear in the calendar and countdowns.
- To scan an existing PDF, open its document details and choose **Scan dates**. Deleting a PDF also removes its linked events.

## Project structure

| Path | Purpose |
| --- | --- |
| [app.jsx](app.jsx) and [style.css](style.css) | React interface and Tailwind styling |
| [server.py](server.py) | FastAPI routes, sessions, file access and SQLite |
| [extraction.py](extraction.py) | PDF reading, OCR and date recognition |
| [public/](public/) | Browser-ready build |
| [test_extraction.py](test_extraction.py) | Synthetic examples for dates and times |

## Development

After the first launch, run the parser tests from the project directory:

```powershell
.\.venv\Scripts\python.exe -m unittest -v test_extraction
```

To rebuild the frontend with Node.js and npm:

```powershell
npm ci
.\build.cmd
```

## Limits and privacy

This is a localhost student project. Keep it off the public internet. Back up the entire data folder privately while the server is stopped. It contains uploaded documents, the SQLite database and session records.

The scanner expects English dates with an explicit year, day-first numeric dates and Indian local time. It reads up to 100 pages, 20,000 characters per page and 10 eligible image pages. OCR may misread digits. Timetable dates can include other branches. Verify suggestions against the original PDF.

English Tesseract model from [@tesseract.js-data/eng](https://www.npmjs.com/package/@tesseract.js-data/eng) 1.0.0, best_int variant. See [Apache 2.0 license](LICENSE_APACHE) for the language data. Third-party components retain their respective licenses.
