import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';

/** A user's face profile as the API returns it (the embedding never leaves the database). */
export interface FaceProfileRecord {
  model: string;
  consentedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

/** What check_in_by_face() returns. */
export interface FaceCheckInRow {
  registrationId: number;
  distance: number;
}

const COLUMNS = `
  model, consented_at AS "consentedAt",
  created_at AS "createdAt", updated_at AS "updatedAt"`;

/**
 * pgvector's text format: "[0.0123,-0.0456,...]". Sequelize has no vector type,
 * so the embedding is sent as text and cast with CAST(:embedding AS vector).
 * @param embedding 512 numbers
 * @returns the vector literal
 */
export const toVectorLiteral = (embedding: number[]): string =>
  `[${embedding.map((value) => Number(value).toString()).join(',')}]`;

/**
 * Database access for face_profiles (migration 012). Raw SQL only: the
 * comparison itself is done in the database (match_face, check_in_by_face).
 */
@Injectable()
export class FaceProfilesRepository {
  /**
   * Creates the FaceProfilesRepository; Nest provides the dependencies.
   * @param sequelize the Sequelize (injected by Nest)
   */
  constructor(private readonly sequelize: Sequelize) {}

  /**
   * @param userId the user
   * @returns their face profile (without the embedding), or undefined
   */
  async findByUserId(userId: number): Promise<FaceProfileRecord | undefined> {
    const rows = await this.sequelize.query<FaceProfileRecord>(
      `SELECT ${COLUMNS} FROM public.face_profiles WHERE user_id = :userId`,
      { replacements: { userId }, type: QueryTypes.SELECT },
    );
    return rows[0];
  }

  /**
   * Saves the user's embedding, replacing the previous one.
   * @param userId the user
   * @param embedding 512 numbers of length 1 (the database CHECK refuses others)
   * @returns the saved profile
   */
  async save(userId: number, embedding: number[]): Promise<FaceProfileRecord> {
    const rows = await this.sequelize.query<FaceProfileRecord>(
      `INSERT INTO public.face_profiles (user_id, embedding, consented_at)
       VALUES (:userId, CAST(:embedding AS vector), NOW())
       ON CONFLICT (user_id) DO UPDATE
         SET embedding = EXCLUDED.embedding, consented_at = EXCLUDED.consented_at
       RETURNING ${COLUMNS}`,
      {
        replacements: { userId, embedding: toVectorLiteral(embedding) },
        type: QueryTypes.SELECT,
      },
    );
    return rows[0];
  }

  /**
   * @param userId the user
   * @returns true when a profile was deleted, false when there was none
   */
  async remove(userId: number): Promise<boolean> {
    const rows = await this.sequelize.query<{ userId: number }>(
      `DELETE FROM public.face_profiles WHERE user_id = :userId
       RETURNING user_id AS "userId"`,
      { replacements: { userId }, type: QueryTypes.SELECT },
    );
    return rows.length > 0;
  }

  /**
   * Finds the attendee of the event whose face is closest, and checks their
   * ticket in (SQL function check_in_by_face, migration 012).
   * @param eventId the event at whose door the photo was taken
   * @param embedding the embedding of the photo
   * @returns the registration checked in and the cosine distance (0 = identical)
   * @throws DatabaseError EM404 (nobody matches) / EM409 (two lookalikes, already
   *   checked in, cancelled...) turned into NOT_FOUND / CONFLICT by SequelizeExceptionFilter
   */
  async checkInByFace(
    eventId: number,
    embedding: number[],
  ): Promise<FaceCheckInRow> {
    const row = await this.sequelize.query<FaceCheckInRow>(
      `SELECT registration_id AS "registrationId", distance
       FROM public.check_in_by_face(:eventId, CAST(:embedding AS vector))`,
      {
        replacements: { eventId, embedding: toVectorLiteral(embedding) },
        type: QueryTypes.SELECT,
        plain: true,
      },
    );
    return row!;
  }
}
