# Bookworm (free version)

A read-aloud app for young children. Take a photo of a book page and the little worm reads it out loud, in French or English.

- **Lis-moi**: reads the page and lights up each word.
- **Je touche**: touch a word to hear it.
- **FR | EN**: change the voice if it guessed the wrong language.

Everything runs on the phone: no account, no tokens, and photos never leave the device. The first visit downloads about 63 MB (use Wi-Fi). After that it works offline.

Plain HTML and JavaScript with no build step. It needs to be served over https (GitHub Pages is fine); opening `index.html` as a file will not work.

## Files

- `index.html`: the app
- `reader/`: finds and reads the words in the photo, then puts them in reading order
- `voice/`: the voices and the timing of each word (`voice/say/` holds the worm's recorded phrases)
- `keep.js`, `sw.js`: keep the files on the phone for offline use

## Credits

- Text reading: PaddleOCR PP-OCRv6 small models (Apache-2.0), ONNX files from ppu-paddle-ocr-models
- French voice: Piper "siwis", SIWIS dataset, University of Edinburgh (CC BY 4.0); English voice: Piper "alba", Edinburgh DataShare (CC BY 4.0). Int8 versions from sherpa-onnx, changed here to also output word timing
- Pronunciation: espeak-ng (GPL-3.0, source: https://github.com/espeak-ng/espeak-ng) through @diffusionstudio/piper-wasm, with its data trimmed to French and English
- Engine: onnxruntime-web (MIT). Fonts: Andika and Baloo 2 (SIL OFL)
