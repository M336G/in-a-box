# in-a-box
**Send any file easily, temporarily, anonymously and for free! Up to 1 GB!**
<img width="1920" height="947" alt="image" src="https://github.com/user-attachments/assets/646f4748-f3d4-4e50-8a4a-103550a60b7c" />


## Prerequisites
- [Bun](https://bun.com/) installed
- A device or server capable of running 24/7
- Sufficient storage (especially for large-scale deployments)

## Running
**1.** [Download the repository manually](https://github.com/M336G/in-a-box/archive/refs/heads/main.zip) or clone it:
```bash
git clone https://github.com/M336G/in-a-box.git
cd in-a-box
```

**2.** Install dependencies with:
- `bun install --production` for production
- `bun install` for development/testing

**3.** Create a `.env` file and fill it according to your needs using [`.env.example`](https://github.com/M336G/in-a-box/blob/main/.env.example) as a template:
- Enter a **custom port** if you need to change the default one (being 9832)
- Add a **8-character token** if you want to access administration endpoints
- Specify a **maximum file size** if you wish to go above 1 gigabyte (the default)
- Choose a **storage directory** in which all of the files will be contained

> [!WARNING]
> Never share your `.env` file and especially your token publicly.

**4.** Start the instance with:
- `bun run start` for production
- `bun run dev` for development/testing

**Once you've done all of this, you should have a running instance of In a box!**

## Usage
Once you've got your instance running, you may use these endpoints (does not include static files):

| Method   | Endpoint   | Description                    | Admin token Required |
|----------|------------|--------------------------------|----------------------|
| `GET`    | `/<file>`  | Download a stored file         | No                   |
| `DELETE` | `/<file>`  | Delete a stored file           | Yes (Bearer token)   |
| `POST`   | `/upload`  | Upload a new file              | No                   |

For `POST /upload`, make sure to supply these parameters in a **multipart form**:
- `file` - The file to upload
- `expiration` - After how many hours will the file be deleted (either `1`, `12`, `24` or `48`)

## Credits
- **[Bun](https://bun.com/)** - For making it much easier & faster to code/execute code
- **[Elysia](https://elysiajs.com/)** - For the entire app's infrastructure
- **[file-type](https://github.com/sindresorhus/file-type)** & **[detect-file-type](https://github.com/dimapaloskin/detect-file-type/)** - To know the file extension on upload