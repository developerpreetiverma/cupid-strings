# Cupid Strings

Tiny cupids paint a photo in the night sky and sign it with a name. Frontend only: the photo is cut out and painted in the browser and is never uploaded.

Try it live: https://developerpreetiverma.github.io/cupid-strings/

    npm install
    npm run dev      # http://localhost:5273
    npm run build    # static site in dist/

- `src/scene.js`: sky, cupids and the timeline (act timings are at the top)
- `src/portrait.js`: plans strokes and strings from the photo (`CUPIDS` sets the flock size)
- `src/matte.js`: background removal
- `src/handwriting.js`: turns a name into pen movements
- `src/sprites.js`: cupid, heart and cloud artwork
- `src/sample.webp`: the sample portrait, a picture with a see-through background. Replace it to change the sample
