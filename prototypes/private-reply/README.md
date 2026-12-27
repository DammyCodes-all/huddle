# Private reply · Phase 4.4 design review

[Budget on phone](Budget-390.png) · [Desktop](Budget-1280.png) · [Review on phone](Review-390.png) · [Desktop](Review-1280.png)

Open the preview with `?review` to jump to a sample recap. Sol introduces the recap in a separate message. Select an answer to change it, or tap **+ Add a need** and reply by text or dictation. The scripted preview keeps your wording in the updated recap. **Never mind** returns to the previous card.

Choose **5–9 pm**, tap the microphone, say “ten thousand naira” and tap the send arrow. Correct the text if needed, then send it. Choose **Firm maximum**, **Live music**, then **Skip**. Edit interests and verify the ₦10,000 cap remains. Try a rough target or a flexible budget and compare the follow-up questions.

The microphone records for up to 20 seconds. Only tapping the send arrow while the recording controls are visible sends the clip to the personal preview server. Cancel or leave the tab to discard a recording. Cancel after upload ignores the result. Whisper runs on the preview server and processes audio in memory. The server writes no audio or transcript files. Use synthetic examples. Reload to reset.

This design study uses scripted prompts, the Hello, Sol artwork and motion, and Hugeicons. It has no live room, planning model or persistent save. Whisper is only for this review. AssemblyAI remains the planned room integration and its forwarding flag is unchanged.

## Run locally

Use Python 3, [whisper.cpp v1.8.2](https://github.com/ggml-org/whisper.cpp/tree/v1.8.2) built with whisper-cli and its ggml-base.en.bin model. Keep binaries and generated files outside Git. Run from this directory, replacing paths with your own. The server listens on all interfaces and relies on an owner-only environment for access. Use localhost or an authenticated HTTPS preview.

```sh
python3 build.py /path/to/review.html
python3 serve.py /path/to/review.html /path/to/whisper-cli /path/to/ggml-base.en.bin
```

Rebuild after edits and refresh. With Python Playwright and Chromium, run the responsive checks and a synthetic microphone test. The latter expects the server on port 3000 and a short synthetic speech clip. The first check writes screenshots beside the HTML.

```sh
python3 check.py /path/to/review.html
ffmpeg -f lavfi -i "flite=text='Ten thousand naira':voice=slt" -af 'adelay=500,apad=pad_dur=0.8' -ar 48000 /path/to/test.wav
python3 check_voice.py /path/to/test.wav
```
