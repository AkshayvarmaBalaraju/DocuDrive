import threading, webbrowser
import uvicorn

if __name__ == '__main__':
    import server
    threading.Timer(2, webbrowser.open, args=('http://127.0.0.1:8765',)).start()
    uvicorn.run(server.app,host='127.0.0.1',port=8765)

