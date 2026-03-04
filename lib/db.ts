import Dexie, { type Table } from "dexie";
import type { Entry, WeeklyReview } from "./types";

export class ConnectionLabDB extends Dexie {
  entries!: Table<Entry, string>;
  weeklyReviews!: Table<WeeklyReview, string>;

  constructor() {
    super("ConnectionLabDB");

    this.version(1).stores({
      entries: "id, entryDate, updatedAt, syncStatus, deleted",
    });

    this.version(2).stores({
      entries: "id, entryDate, updatedAt, syncStatus, deleted",
      weeklyReviews: "id, weekStartDate, updatedAt, syncStatus",
    });
  }
}

export const db = new ConnectionLabDB();
