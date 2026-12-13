import { z } from "zod";

/**
 * The most bytes one read_bytes call accepts: any length. MCP sends each byte
 * as two hex characters in both structuredContent and the text block, so a
 * read larger than a client's response frame may not be delivered in one
 * reply; such a range can be read as consecutive calls.
 */
export const MAX_READ_BYTES_LENGTH = Number.MAX_SAFE_INTEGER;

/** How an agent reads a range too large for one response. */
export const READ_BYTES_CONTINUATION =
  "A range too large for one response can be read as consecutive calls, each starting at the previous address plus its returned_bytes.";

/** Provider-owned bytes and exact coverage of one requested memory interval. */
export const nativeByteReadSchema = z
  .object({
    address: z.string(),
    requested_bytes: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    returned_bytes: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
    bytes_hex: z.string().regex(/^(?:[a-f0-9]{2})*$/u),
    complete: z.boolean(),
  })
  .superRefine((value, context) => {
    if (
      value.returned_bytes * 2 !== value.bytes_hex.length ||
      value.returned_bytes > value.requested_bytes ||
      value.complete !== (value.returned_bytes === value.requested_bytes)
    )
      context.addIssue({
        code: "custom",
        message: "Read-byte length and completeness disagree",
      });
  });
