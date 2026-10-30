const RESOURCE_ID_PREFIX = "CCGHTS-RES-";
const RESOURCE_CODE_PREFIX = "RES-";

export function formatResourceId(sequence: string | bigint) {
  const parsedSequence = BigInt(sequence);
  if (parsedSequence < 1n) {
    throw new Error("Resource ID sequence must be a positive integer.");
  }

  return `${RESOURCE_ID_PREFIX}${parsedSequence.toString().padStart(3, "0")}`;
}

export function resourceCodeFromId(resourceId: string) {
  const match = resourceId.match(/^CCGHTS-RES-([0-9]{3,})$/);
  if (!match) {
    throw new Error("Resource ID must use the CCGHTS-RES-### format.");
  }

  return `${RESOURCE_CODE_PREFIX}${match[1]}`;
}
