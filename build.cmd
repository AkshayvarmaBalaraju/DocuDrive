@echo off
cd /d "%~dp0"
call node_modules\.bin\esbuild.cmd app.jsx --bundle --minify --loader:.woff=file --loader:.woff2=file --outfile=public/app.js || exit /b 1
call node_modules\.bin\tailwindcss.cmd -i style.css -o public/styles.css --content ./app.jsx --minify
