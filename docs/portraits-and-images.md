# Portraits and image uploads

Characters and companions support an optional portrait URL. Select the portrait or leaf beside the character name to open **Character portrait**. Paste a full HTTP or HTTPS image URL and choose **Save portrait**. Clear the URL to remove it from the sheet. A broken image displays the leaf placeholder, and the portrait remains editable. The empty leaf highlights on hover; an existing portrait keeps its image unchanged.

The portrait URL is saved with the character in browser or account storage and retained in portable backups, imports, copies and linked companion transfers. It is the optional `avatar` string on the runtime character and on `SheetDocumentV1.character`. Existing v1 documents without that field remain valid. Portraits use URLs; they do not embed local image bytes in a sheet. URL validation rejects credentials and non-HTTP(S) schemes.

## Copying an image prompt

Shift-click the portrait, including an empty leaf, to copy an image-generation prompt to the clipboard. Normal clicks open the portrait editor. The shortcut has no extra button or tooltip hint; a brief checkmark confirms a successful copy. If clipboard access fails, a brief error indicator appears instead.

The prompt begins with **Create an image of** and uses the name, pronouns when present, visual cues from the Calling, the first item with positive damage and all armor-granting items. Bag of Bones is explicitly skeletal. Creature companions include their selected Perks and natural attack. Private notes, account details and settings are excluded. The style describes whimsical fantasy cartoon line art, a limited color palette and solid shading; the prompt can be edited before pasting it into an image tool. Nothing is sent to an image-generation service automatically.

## Uploading an image

When signed in with account-storage access, the portrait editor and the GM NPC, custom item and scene editors also offer **Choose image** and **Upload image**. The full-width dashed area accepts a single dropped image or opens the file picker with **Choose image**. Both paths use the same size/type validation. Dropping or selecting a file does not upload it. The explicit upload action stores the processed image through Aegis and fills the ordinary URL field. Save the editor to apply that URL. Existing external URLs and previously saved GM Blob images remain supported; the upload option does not change how those image fields are stored.

Aegis accepts JPEG, PNG, WebP and AVIF files up to 5 MiB and 25 million source pixels. It produces a still, center-cropped square WebP up to 512×512 without enlarging small originals. The original is not retained. Scene artwork can use an external URL to preserve its original aspect ratio and resolution.

**Uploaded images are publicly accessible to anyone with the URL**, even when the character sheet is private. The editor states this before uploading. Saving a URL in a local sheet does not make the hosted image private. Clearing or replacing a field, canceling an editor or deleting a character does not delete hosted image assets, since other sheets or scenes may reference them.

Aegis atomically enforces a separate allowance of **1,000 images and 100 MiB of processed image data per user for Brighter Worlds**. The application also reserves at most ten upload attempts per minute in versioned account storage. Quota, validation and service errors leave the existing image URL intact. A lost upload response is not retried automatically because each upload creates a new asset. Successful image metadata is retained privately in the uploading account’s browser cache; native documents and portable backups store only the URL.

## API

`POST /api/images` accepts raw file bytes. It requires a fresh registered account with application access, same-origin checks, `X-Brighter-Worlds-Upload: 1` and the expected `X-Brighter-Worlds-Owner`. Identity comes from the verified session, never from the file or header. An account mismatch returns 409 before image processing. Actual streamed bytes are bounded before forwarding to the existing Aegis `uploadImage` RPC under app ID `bwo`.

The response is Aegis’s processed image metadata with status 201 and `Cache-Control: no-store`. Errors include invalid image (400), account/access refusal (401/403), account change (409), upload size (413), upload rate (429), image/document allowance (507), and unavailable processing/storage (503). Raw service errors are not exposed. Account changes or a closed/replaced editor prevent a late result from being applied.

Local uploads require the existing local Ankh/Aegis services and Aegis’s local image-serving configuration. The consumer stores the URL returned by the service without substituting a production image host. External URLs remain usable without those services.
