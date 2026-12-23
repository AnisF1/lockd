declare const __VERSI__: string
/** Alamat kode sumber (package.json: repository); kosong = tautannya tidak ditampilkan. */
declare const __REPO__: string
declare module '*.wasm?url' {
  const url: string
  export default url
}
declare module 'sql.js' {
  interface Statement {
    step(): boolean
    getAsObject(): Record<string, unknown>
    free(): void
  }
  export interface Database {
    exec(sql: string): Array<{ columns: string[]; values: unknown[][] }>
    run(sql: string, params?: unknown[]): Database
    prepare(sql: string, params?: unknown[]): Statement
    getRowsModified(): number
    export(): Uint8Array
    close(): void
  }
  export default function initSqlJs(opts?: { locateFile?: (file: string) => string }): Promise<{ Database: new (data?: Uint8Array) => Database }>
}
