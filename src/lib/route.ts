import type { Route } from "next"

/**
 * A path put together from data at run time. Next checks a literal path
 * against the routes that exist; a path built from an order number or a query
 * string cannot be checked that way, so it passes through here.
 */
export const route = (path: string) => path as Route
