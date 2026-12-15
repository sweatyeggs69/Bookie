<img width="98" alt="bookie-icon" src="https://github.com/user-attachments/assets/46af76cc-8014-45b0-a664-97f09afd224a" />

# Bookie

A self-hosted ebook manager built for simplicity. Organize your library, fetch metadata, and send books directly to your eReader.

[![Discord](https://img.shields.io/discord/1408095311661891796?label=Discord&logo=discord&style=for-the-badge)](https://discord.gg/CrsSPrBwsC)

> This project is built with Claude.

<img width="1669" height="1243" alt="Bookie UI" src="https://github.com/user-attachments/assets/fa2d8231-cd6a-4217-8438-bf36d0dc209c" />

---

## Features

**Library Management**
- Multi-format support: EPUB, PDF, MOBI, AZW, AZW3, FB2, DJVU, CBZ, CBR, and TXT
- Automatic metadata fetching from Open Library, Apple Books, and Goodreads
- Cover extraction, search, and direct embedding into EPUB files
- Series tracking and tagging (think shelves, minus the complexity)

**Organization**
- Configurable file rename schemes and folder structures
- EPUB cleanup on upload or across the library: writes Bookie's metadata into the file, removes distributor pages and Calibre/Sigil leftovers, fixes and styles chapter headings, rebuilds a missing table of contents, and fixes all-caps table of contents entries (pick the steps in Settings > EPUB Cleanup, where you can also preview them on any EPUB)

**E-reader Access**
- OPDS feed at `/opds` for apps like KOReader (enable it in Settings > Account, then sign in with your Bookie username and password)
- KOReader progress sync at `/kosync`, so reading position stays in step across devices and shows on each book (enable it in Settings > Account, then in KOReader choose Tools > Progress sync > Custom sync server)

<img width="1969" height="1684" alt="image" src="https://github.com/user-attachments/assets/6e0b7c14-3422-4f36-8c32-9d1043fa7f93" />

>[!NOTE]
>When migrating from a different solution, it is recommended you import your books into Bookie to ensure proper metadata management.

## Docker Compose

```yaml
services:
  bookie:
    container_name: bookie
    image: ghcr.io/sweatyeggs69/bookie:latest
    ports:
      - "5000:5000"
    volumes:
      - /path/to/config:/app/data
    environment:
      - SESSION_COOKIE_SECURE=false  # Required when accessing over HTTP
    restart: unless-stopped
```

Access the UI at http://localhost:5000

## Companion Apps (Unoffical)
- Bookie Reader https://github.com/OmegaRa/Bookie-Reader

## License

MIT
