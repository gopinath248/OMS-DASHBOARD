const STAFF_USER_ID_SUFFIX = "CCGHTS";

export function normalizeStaffNamePrefix(name: string): string {
  return name
    .normalize("NFKD")
    .toUpperCase()
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]/gu, "");
}

export function highestStaffUserIdSequence(name: string, userIds: readonly string[]): bigint {
  const prefix = `${normalizeStaffNamePrefix(name)}${STAFF_USER_ID_SUFFIX}`;
  let highestSequence = 0n;

  for (const userId of userIds) {
    const normalizedId = userId.toUpperCase();
    if (!normalizedId.startsWith(prefix)) continue;

    const sequenceText = normalizedId.slice(prefix.length);
    if (!/^\d+$/.test(sequenceText)) continue;

    const sequence = BigInt(sequenceText);
    if (sequence > highestSequence) highestSequence = sequence;
  }

  return highestSequence;
}

export function formatStaffUserId(name: string, sequence: bigint | string): string {
  const prefix = normalizeStaffNamePrefix(name);
  if (!prefix) {
    throw new Error("Name must contain at least one letter or number to generate a User ID.");
  }

  return `${prefix}${STAFF_USER_ID_SUFFIX}${BigInt(sequence).toString().padStart(3, "0")}`;
}
