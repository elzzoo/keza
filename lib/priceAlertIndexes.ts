import { strictRedisGet, strictRedisSmembers } from "./redis";

export async function getStrictIdsFromIndex(key: string): Promise<string[]> {
  try {
    return await strictRedisSmembers<string>(key);
  } catch (error) {
    if (!/WRONGTYPE/i.test(String(error))) throw error;
    const legacyIds = await strictRedisGet<unknown>(key);
    if (!Array.isArray(legacyIds) || !legacyIds.every((id) => typeof id === "string")) {
      throw new Error(`Invalid legacy alert index: ${key}`);
    }
    return legacyIds;
  }
}
