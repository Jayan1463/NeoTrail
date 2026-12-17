# Ceraph camera test images

Per-screen test images for `<CeraphCamera />` from
`@ceraph/react-native-mcp/shim`. The filename (without extension) is
the mediaKey you pass on the JSX tag.

## Three ways to wire a camera

`<CeraphCamera />` (no `mediaKey`) — uninitialized. Falls back to a
bundled 1024x1024 black PNG that ships with the package, so the screen
renders. The MCP's `ceraph_doctor` lists these as info findings so an
AI assistant can prompt you to make a deliberate choice. Pick from:

1. `<CeraphCamera mediaKey="default" />` — explicit acknowledgment of
   the black PNG. Right answer for most form / upload / permission
   flows where the image content doesn't matter.
2. `<CeraphCamera mediaKey="profile" />` — a specific test image you
   provide (this folder). Drop `profile.jpg` (or `.png` / `.webp` /
   `.heic`) here. The agent can write the file for you via
   `ceraph_add_camera_image`.
## Naming

Lowercase + hyphen-separated, descriptive of what the image represents:

- `profile.jpg` — face photo for a profile picture screen
- `id-card.png` — government-issued ID for a KYC scan screen
- `product-photo.jpg` — a product image for an upload screen

Supported extensions: `.jpg`, `.jpeg`, `.png`, `.webp`, `.heic`.
Extension priority on collision: jpg > jpeg > png > webp > heic.

## Workflow

1. Drop the image into this folder with the right filename.
2. Reference it on the tag:
   ```tsx
   import { CeraphCamera } from "@ceraph/react-native-mcp/shim";
   <CeraphCamera mediaKey="profile" />
   ```
3. Regenerate the registry: call the MCP tool
   `rn_sync_camera_registry`, or just call `ceraph_doctor` — it
   syncs the registry automatically.
4. In `App.tsx` or your root layout (once):
   ```tsx
   import { installCeraph } from "@ceraph/react-native-mcp/shim";
   useEffect(() => { installCeraph(); }, []);
   ```
   `installCeraph()` loads the generated registry from
   `./.ceraph/camera-images/_registry` and wires the deep-link
   handlers Ceraph uses.

Commit these images so flows are reproducible across machines and CI.
