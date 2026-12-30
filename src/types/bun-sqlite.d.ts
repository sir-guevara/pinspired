declare module "bun:sqlite" {
  export class Database {
    constructor(filename: string, options?: { create?: boolean });
    exec(sql: string): void;
    prepare(sql: string): Statement;
    transaction<T extends (...args: never[]) => unknown>(callback: T): T;
  }

  export interface Statement {
    get(...bindings: unknown[]): unknown;
    all(...bindings: unknown[]): unknown[];
    run(...bindings: unknown[]): { changes: number; lastInsertRowid: number | bigint };
  }
}
