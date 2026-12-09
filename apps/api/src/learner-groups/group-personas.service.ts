import { join } from 'node:path';
import { Injectable } from '@nestjs/common';
import { type GroupPersona, GroupPersonaSchema } from '@tandem/schemas';
import { parseJsonFile } from '@tandem/schemas/files';
import { z } from 'zod';

/** Written by the team and validated by the seed too: personas have no table in V1. */
const PERSONAS_FILE = join(import.meta.dirname, '..', '..', '..', '..', 'data', 'personas.json');

/**
 * The typical groups a trainer starts from (ADR-0003). Read once, when the API starts: an invalid
 * file stops the start rather than failing on the first request.
 */
@Injectable()
export class GroupPersonasService {
  private readonly personas: readonly GroupPersona[] = parseJsonFile(
    z.array(GroupPersonaSchema),
    PERSONAS_FILE,
  );

  list(): readonly GroupPersona[] {
    return this.personas;
  }
}
