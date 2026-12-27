export const PROTOCOL: 1;
export type Wanted = { id?: string; isrc?: string; deezer?: string; title: string; artists: string[]; album?: string; duration?: number; track?: number; disc?: number; year?: number; explicit?: boolean };
export type Stream = { url: string; format?: string; bitrate?: number; label?: string; expires?: number; bitDepth?: number; sampleRate?: number; atmos?: boolean };
export type Track = { id: string; title: string; artists: { id?: string; name: string }[]; album?: { id?: string; title: string; cover?: string }; duration: number; cover?: string; isrc?: string; track?: number; disc?: number; year?: number; explicit?: boolean };
export type Item = { type: 'album' | 'playlist' | 'artist'; id: string; title: string; subtitle?: string; cover?: string; year?: number; count?: number };
export type Manifest = { id: string; name: string; version?: string; description?: string; logo?: string; resources: ('stream' | 'lyrics' | 'catalog' | 'search')[]; catalogs?: { id: string; type: 'album' | 'playlist' | 'artist' | 'track'; name: string }[]; needsConfig?: boolean; configure?: string };
export type Context<C = any> = { config: C | null; request: Request };
type Or<T> = Promise<T | null | undefined> | T | null | undefined;
export type Handlers<C = any> = {
	manifest: Manifest | ((ctx: Context<C>) => Manifest | Promise<Manifest>);
	stream?(want: Wanted, ctx: Context<C>): Or<Stream[]>;
	lyrics?(want: Wanted, ctx: Context<C>): Or<{ format: 'lrc' | 'ttml' | 'text'; text: string }>;
	catalog?(id: string, page: { skip: number }, ctx: Context<C>): Or<{ items?: Item[]; tracks?: Track[]; more?: boolean }>;
	search?(q: string, ctx: Context<C>): Or<{ tracks?: Track[]; albums?: Item[]; artists?: Item[]; playlists?: Item[] }>;
	album?(id: string, ctx: Context<C>): Or<{ item: Item; tracks: Track[] }>;
	playlist?(id: string, ctx: Context<C>): Or<{ item: Item; tracks: Track[] }>;
	artist?(id: string, ctx: Context<C>): Or<{ item: Item; tracks?: Track[]; albums?: Item[] }>;
	cache?: Partial<Record<'manifest' | 'stream' | 'lyrics' | 'search' | 'catalog' | 'album' | 'artist' | 'playlist', number>>;
};
export function addon<C = any>(handlers: Handlers<C>): { fetch(request: Request): Promise<Response> };
export function serve(it: { fetch(request: Request): Promise<Response> }, port?: number): Promise<void>;
export class Failed extends Error { constructor(status: number, message: string); status: number; }
export function encodeConfig(o: unknown): string;
export function decodeConfig(s: string): any;
export function wanted(q: URLSearchParams): Wanted;
export function plain(s: string): string;
export function parse(title: string | undefined): { core: string; versions: string };
export function match<T extends { title: string; artists: string[]; album?: string; duration?: number; isrc?: string | string[] }>(want: Wanted, candidates: T[]): T | null;
