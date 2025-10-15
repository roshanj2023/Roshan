# Roshan Chess Arena

Static chess experience with a built-in engine written in vanilla JavaScript.

## Getting started

Open `index.html` in your favourite browser or serve the project locally:

```bash
python -m http.server 8000
```

Then navigate to <http://localhost:8000> to start playing.

If you're using the hosted container environment, expose the server by opening the **Ports** panel in the left sidebar, adding port `8000`, and selecting **Open in Browser**. (Some interfaces label this action as "Open Port 8000".)

## Features

- Fully interactive board with move highlighting and last-move tracking.
- Rule-respecting engine supporting castling, promotion, en passant, and draw detection.
- Optional computer opponent with three difficulty levels powered by a lightweight minimax search.
- Accessible controls, move list tracking, and responsive layout for desktop and mobile screens.