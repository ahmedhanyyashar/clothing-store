import {
  isPhotoType,
  MAX_PHOTO_BYTES,
  MAX_PHOTOS,
} from "./rules"

export type UploadedPhoto = {
  key: string
  url: string
  name: string
}

/** Why a file cannot be a photo, or null if it can. Checked before anything is sent. */
export function photoProblem(file: {
  name: string
  type: string
  size: number
}) {
  if (!isPhotoType(file.type))
    return `${file.name} is not a JPEG, PNG or WebP image.`
  if (file.size === 0) return `${file.name} is empty.`
  if (file.size > MAX_PHOTO_BYTES)
    return `${file.name} is over ${MAX_PHOTO_BYTES / 1024 / 1024} MB.`
  return null
}

/** The longest side a stored photo keeps: larger than any screen shows it. */
const MAX_SIDE = 2000

/**
 * Draws the photo again at a sensible size. A photo that is re-drawn carries
 * none of the metadata of the original, such as where it was taken. Where the
 * browser cannot decode or re-encode the file, the original is sent unchanged.
 */
export async function cleanPhoto(
  file: File
): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(
      1,
      MAX_SIDE / Math.max(bitmap.width, bitmap.height)
    )
    const canvas = document.createElement("canvas")
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas
      .getContext("2d")!
      .drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, file.type, 0.9)
    )
    if (!blob || blob.type !== file.type) return file
    return new File([blob], file.name, { type: file.type })
  } catch {
    return file
  }
}

type Upload = {
  key: string
  url: string
  fields: Record<string, string>
  publicUrl: string
}

/** Asks the app for one upload form per file. */
async function requestUploads(files: File[]) {
  const response = await fetch("/api/uploads/presign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      files: files.map(({ type, size }) => ({
        type,
        size,
      })),
    }),
  })
  if (!response.ok) {
    const { detail } = (await response
      .json()
      .catch(() => ({}))) as { detail?: string }
    throw new Error(
      detail ?? "Could not prepare the upload."
    )
  }
  const { uploads } = (await response.json()) as {
    uploads: Upload[]
  }
  return uploads
}

/** Posts one file to the address its form names. */
async function post(file: File, upload: Upload) {
  const form = new FormData()
  for (const [name, value] of Object.entries(upload.fields))
    form.append(name, value)
  // the file goes last: S3 ignores any field after it
  form.append("file", file)
  const sent = await fetch(upload.url, {
    method: "POST",
    body: form,
  })
  if (!sent.ok)
    throw new Error(`${file.name} could not be uploaded.`)
  return {
    key: upload.key,
    url: upload.publicUrl,
    name: file.name,
  }
}

/**
 * Sends photos straight to the bucket, each with its own one-time form from
 * the app. Throws a sentence for the admin if any file is refused; photos
 * that did arrive before the failure are left for the sweep of unused files.
 */
export async function uploadPhotos(
  chosen: File[]
): Promise<UploadedPhoto[]> {
  if (chosen.length === 0) return []
  if (chosen.length > MAX_PHOTOS)
    throw new Error(
      `Add up to ${MAX_PHOTOS} photos at a time.`
    )
  for (const file of chosen) {
    const problem = photoProblem(file)
    if (problem) throw new Error(problem)
  }
  const files = await Promise.all(chosen.map(cleanPhoto))
  for (const file of files) {
    const problem = photoProblem(file)
    if (problem) throw new Error(problem)
  }

  const uploads = await requestUploads(files)

  return Promise.all(
    files.map((file, index) => post(file, uploads[index]))
  )
}
