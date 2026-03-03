import Dexie, { type Table } from "dexie";
import type { Entry } from "./types";

export class ConnectionLabDB extends Dexie {
  entries!: Table<Entry, string>;

  constructor() {
    super("ConnectionLabDB");
    this.version(1).stores({
      entries: "id, entryDate, updatedAt, syncStatus, deleted",
    });
  }
}

export const db = new ConnectionLabDB();
