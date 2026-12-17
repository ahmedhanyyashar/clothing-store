import { nameOf } from "../config"

/** The tag on the server's disk that the daily snapshot policy selects. */
export const snapshotTag = {
  key: "DailySnapshot",
  value: nameOf("server"),
}
