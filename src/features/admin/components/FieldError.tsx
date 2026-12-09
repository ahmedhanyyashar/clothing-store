/** A problem with one field, announced as soon as it appears. */
export function FieldError({
  message,
}: {
  message?: string
}) {
  return message ? (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  ) : null
}
