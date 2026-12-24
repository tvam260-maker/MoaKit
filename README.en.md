# MoaKit

Read & edit docs, e-books & media on your device

MoaKit opens PDF, Hangul (HWP, HWPX), Word, Excel, PowerPoint, EPUB, Markdown, HTML, pictures, video and audio in one app. It runs in the browser on phones and computers.

- Your files are processed only on your device and are never uploaded.
- No sign-up, no login, no ads.
- Once installed, it works without internet.

> **본 제품은 한컴의 HWP 문서 파일(.hwp) 공개 문서를 참고하여 개발하였습니다.** (This product was developed with reference to Hancom's published HWP document file format.)
> An unofficial test version, not affiliated with Hancom, Microsoft or Adobe. The screen may differ from the original, so check important content against it.

## Terms of use

**Unauthorised copying and redistribution are prohibited. The open-source software included here follows its own licences.**

## 1. Open a file

Press **Open file**, or drop a file on the screen. Choose several pictures or songs at once to go through them in order. Old DOC, XLS and PPT files, and files protected by a password or DRM, cannot be opened. A PDF with a password can be opened if you know the password.

| Kind | Formats |
|---|---|
| Documents | PDF, HWP, HWPX, DOCX, XLSX, PPTX, CSV, MD, HTML |
| E-books | EPUB |
| Pictures | JPG, PNG, GIF, WebP, BMP, SVG, HEIC, TIFF and more |
| Video | MP4, MOV, WebM, MKV (depends on your device) |
| Audio | MP3, M4A, AAC, WAV, FLAC, OGG, OPUS, WMA, AIFF, AMR |
| Subtitles | SMI, SRT, VTT, ASS |

## 2. Read

Swipe the menu row sideways to see all buttons. Buttons that do not apply to a file are hidden.

- **Reading** fits the text to your screen. **Original** shows the pages as they are. In a PDF, headings, lists, tables and pictures are rebuilt from where the letters and lines are. Swipe a wide table sideways. If a page looks wrong, use **Original**.
- **Half page** splits a page that holds two pages side by side.
- **Rotate** turns the page sideways. **Full screen** hides the menu: double-tap to bring it back.
- **Search** finds a word. **Copy text** copies the whole text. **Info** shows counts.
- **Highlight**: swipe sideways over the text. Use ↑ ↓ to go from one highlight to the next.
- **Read text**: press and hold, or draw a box, to read text inside a picture or a scan. It reads Korean, Hanja and English. Check numbers against the original.

MoaKit remembers where you were in each file.

## 3. Edit and write

- **Edit** changes the text of DOCX, HWPX and MD files. Tap a paragraph, change it, press **Done**, then **Save**. A copy is made and your original is unchanged. ▣ marks a picture, table or footnote and cannot be deleted.
- **New note** on the home screen saves as you type. Leave an empty line between paragraphs. **Save** makes a DOCX or MD file.

HWP files cannot be edited. Convert them to DOCX first.

## 4. Convert

- **Convert to DOCX** turns HWP, HWPX and PDF files into Word documents. With PDF, the layout is guessed from where the letters and lines are. It works best for papers and reports. Equations and complex pages will be messy.
- **Save as PDF** is only in the installed version. In the print window, choose "Save as PDF" as the printer.

Compare the result with the original before you send or print it.

## 5. Split and join

- **PDF and EPUB**: press **Split** and type pages like `1-10, 15`, or choose chapters. Press **Join** to add more files of the same kind.
- **MP3, M4A, MP4, MOV**: press **Cut** and set the start and end, or press **Join**. Quality does not change. Video can only be cut at certain frames, so the start may move a few seconds earlier.

Files split from a password-protected PDF have no password. Digital signatures stop being valid.

## 6. Listen and watch

- **Set A** and **Set B** repeat one part. **Repeat** goes through one file, all files or a folder.
- **Black screen** keeps the sound playing on phones that stop it when the screen turns off.
- **Subtitles** loads a subtitle file. Text subtitles inside MP4 and MKV files appear by themselves.

## 7. What is stored

**Keep** saves a copy inside the app so you can open it from the home screen of the app. Highlights, your place in each file, notes and unsaved edits also stay in this browser on this device. They are not shared with other devices or browsers. Clearing the browser's site data or removing the app deletes them all, so save important work as a file.

**Move my data** on the home screen puts all of this in one zip file. Press **Export**, save the file, then press **Import** in MoaKit on the new phone or address. Music and video are included only if you tick them. Importing never deletes what is already there. The file has no password, so do not send it to others. In the Claude app the limit is 200 MB.

## 8. Install

- **Android and computers**: open the address in Chrome and press **Install app**.
- **iPhone**: open the address in Safari, then Share → **Add to Home Screen**.

Open the app once while online and wait for "Ready to use without internet."

## 9. Language

MoaKit is in Korean if your device is set to Korean, and in English otherwise. Press **한국어** or **English** on the home screen to change it.

## 10. Open-source software

Rights to each belong to its authors. The copying terms above do not apply to them.

| Name | Used for | Licence |
|---|---|---|
| PDF.js | PDF | Apache-2.0 |
| docx-preview | Word | Apache-2.0 |
| JSZip | Packed documents | MIT |
| pako | Unpacking | MIT |
| Tesseract, tesseract.js-core, tessdata_fast | Reading text | Apache-2.0 |
| heic2any | HEIC pictures | MIT |
| UTIF.js | TIFF pictures | MIT |
| @audio/decode-amr (opencore-amr) | AMR audio | Apache-2.0 |
| @audio/decode-wma (FFmpeg) | WMA audio | LGPL-2.1 or later |

The full licences of the files included in the app are in `lib/LICENSE.txt`. docx-preview, heic2any, UTIF.js, tesseract.js-core and the @audio modules are downloaded from jsDelivr, where their licences can be read.
