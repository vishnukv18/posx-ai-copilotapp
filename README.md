# PosX Pilot – Prototype

Clickable phone prototype of the PosX Pilot app, with the Copilot chat. All figures are sample data; nothing connects to a live system.

## Run it

Open `index.html` in a browser, or serve the folder:

```
python3 -m http.server 8000
```

Then go to http://localhost:8000. Any domain and password work on the sign-in screens.

## Files

- `index.html` – page shell
- `app.js` – screens, navigation and filters
- `data.js` – sample figures
- `copilot.js` – Copilot's answers, and the link between the chat and the app
- `styles.css` – styles
- `chatbot/` – the Posibolt chatbot widget
- `assets/` – icons and images
