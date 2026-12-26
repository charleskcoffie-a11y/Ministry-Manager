import type { Song } from '../types';

const COLLECTION_ORDER: Record<string, number> = {
    MHB: 1,
    HYMNS: 1,
    GENERAL: 1,
    SONGS: 1,
    CANTICLES_EN: 2,
    CANTICLES: 2,
    CANTICLE: 2,
    CANTICLES_FANTE: 3,
    CAN: 4,
    LOCAL: 4,
    GHANA: 4,
};

export const normalizeCollectionKey = (value: string | null | undefined) => String(value ?? '').trim().toUpperCase();
export const normalizeSongCode = (value: string | null | undefined) => String(value ?? '').trim().toUpperCase();
const normalizeSongTitle = (value: string | null | undefined) => String(value ?? '').toLowerCase().replace(/\s+/gu, ' ').trim();

const toPositiveSongNumber = (value: number | null | undefined) => {
    if (Number.isInteger(value) && Number(value) > 0) {
        return Number(value);
    }

    return null;
};

export const buildSongIdentityKey = (song: Song) => {
    const collection = normalizeCollectionKey(song.collection);
    const code = normalizeSongCode(song.code);
    const number = toPositiveSongNumber(song.number);

    if (collection && code && number !== null) {
        return `CODE_NUMBER|${collection}|${code}|${number}`;
    }

    if (collection && code) {
        return `CODE|${collection}|${code}`;
    }

    if (collection && number !== null) {
        return `NUMBER|${collection}|${number}`;
    }

    return `TITLE|${collection}|${normalizeSongTitle(song.title)}`;
};

const hasLyrics = (value: string | null | undefined) => Boolean(String(value ?? '').trim());

const selectPreferredSong = (currentSong: Song, candidateSong: Song) => {
    const currentHasLyrics = hasLyrics(currentSong.lyrics);
    const candidateHasLyrics = hasLyrics(candidateSong.lyrics);

    if (currentHasLyrics !== candidateHasLyrics) {
        return candidateHasLyrics ? candidateSong : currentSong;
    }

    return Number(candidateSong.id) < Number(currentSong.id) ? candidateSong : currentSong;
};

export const dedupeSongs = (items: Song[]) => {
    const canonicalByIdentity = new Map<string, Song>();

    for (const song of items) {
        const identityKey = buildSongIdentityKey(song);
        const existingSong = canonicalByIdentity.get(identityKey);

        if (!existingSong) {
            canonicalByIdentity.set(identityKey, song);
            continue;
        }

        canonicalByIdentity.set(identityKey, selectPreferredSong(existingSong, song));
    }

    return [...canonicalByIdentity.values()];
};

export const sortSongs = (left: Song, right: Song) => {
    const leftCollectionOrder = COLLECTION_ORDER[normalizeCollectionKey(left.collection)] ?? 99;
    const rightCollectionOrder = COLLECTION_ORDER[normalizeCollectionKey(right.collection)] ?? 99;

    if (leftCollectionOrder !== rightCollectionOrder) {
        return leftCollectionOrder - rightCollectionOrder;
    }

    const leftNumber = left.number ?? Number.MAX_SAFE_INTEGER;
    const rightNumber = right.number ?? Number.MAX_SAFE_INTEGER;
    if (leftNumber !== rightNumber) {
        return leftNumber - rightNumber;
    }

    return left.title.localeCompare(right.title);
};

export const normalizeSearchText = (value: string | number | null | undefined) =>
    String(value ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/gu, '')
        .replace(/[ɛƐ]/gu, 'e')
        .replace(/[ɔƆ]/gu, 'o')
        .replace(/[ŋŊ]/gu, 'n')
        .replace(/[ɖƉ]/gu, 'd')
        .replace(/&/gu, ' and ')
        .replace(/['’`]/gu, '')
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .toLowerCase()
        .replace(/\s+/gu, ' ')
        .trim();
