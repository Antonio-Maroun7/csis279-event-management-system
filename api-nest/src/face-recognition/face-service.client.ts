import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** How long the API waits for the face service (a CPU embedding takes ~0.5 s). */
export const FACE_SERVICE_TIMEOUT_MS = 20_000;

/** The message every "the face service can't answer" case gives the user. */
export const FACE_SERVICE_DOWN =
  'Face recognition is not available right now: please use the ticket code';

/** What POST /embeddings answers. */
interface EmbeddingAnswer {
  embedding: number[];
  faces: number;
  probability: number;
  /** how much the head is turned (from the landmarks); > 0: turned to the person's left */
  yaw?: number;
}

/** One face of a photo: its embedding and how much the head is turned. */
export interface FaceAnalysis {
  /** 512 numbers of length 1 */
  embedding: number[];
  /** (nose x - middle of the eyes x) / eye distance; null when the service doesn't send it */
  yaw: number | null;
}

/**
 * HTTP client of the Python face service (face-service/, docker compose).
 *
 * The service turns a photo into a 512-number embedding (MTCNN +
 * InceptionResnetV1, VGGFace2 weights) and stores nothing. It is optional: when
 * it is down, only the face features fail, with SERVICE_UNAVAILABLE, and the
 * rest of the API keeps working.
 *
 * Configuration (api-nest/.env): FACE_SERVICE_URL (default
 * http://localhost:8000) and FACE_SERVICE_KEY (sent as X-Face-Service-Key).
 */
@Injectable()
export class FaceServiceClient {
  private readonly logger = new Logger(FaceServiceClient.name);

  /**
   * Creates the FaceServiceClient; Nest provides the dependencies.
   * @param config the ConfigService (injected by Nest)
   */
  constructor(private readonly config: ConfigService) {}

  /**
   * Asks the face service for the embedding of the largest clear face
   * (used by enrollment and the door check-in).
   * @param image the photo, base64 or a data URL
   * @param singleFace true when enrolling: refuse a photo with several clear faces
   * @returns 512 numbers of length 1
   * @throws BadRequestException with the service's message when the photo can't
   *   be used ("No face found in the photo", "More than one face...")
   * @throws ServiceUnavailableException when the service is down, too slow, or
   *   answers anything else (the cause is logged, never sent to the client)
   */
  async embed(image: string, singleFace: boolean): Promise<number[]> {
    return (await this.analyze(image, singleFace)).embedding;
  }

  /**
   * Like embed, plus the yaw of the face (how much the head is turned), for
   * the liveness challenge of "sign in with face".
   * @param image the photo, base64 or a data URL
   * @param singleFace refuse a photo with several clear faces
   * @returns the embedding and the yaw
   * @throws BadRequestException / ServiceUnavailableException like embed
   */
  async analyze(image: string, singleFace: boolean): Promise<FaceAnalysis> {
    const url = `${this.config.get<string>('FACE_SERVICE_URL') ?? 'http://localhost:8000'}/embeddings`;

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Face-Service-Key':
            this.config.get<string>('FACE_SERVICE_KEY') ?? '',
        },
        body: JSON.stringify({ image, single_face: singleFace }),
        signal: AbortSignal.timeout(FACE_SERVICE_TIMEOUT_MS),
      });
    } catch (error) {
      this.logger.error(
        `Face service unreachable at ${url}: ${(error as Error).message}`,
      );
      throw new ServiceUnavailableException(FACE_SERVICE_DOWN);
    }

    if (response.status === 422) {
      // the photo is the problem: the service's message is meant for the user
      const body = (await response.json().catch(() => ({}))) as {
        detail?: unknown;
      };
      throw new BadRequestException(
        typeof body.detail === 'string'
          ? body.detail
          : 'This photo cannot be used',
      );
    }
    if (!response.ok) {
      this.logger.error(`Face service answered HTTP ${response.status}`);
      throw new ServiceUnavailableException(FACE_SERVICE_DOWN);
    }

    const body = (await response.json()) as EmbeddingAnswer;
    if (!Array.isArray(body.embedding) || body.embedding.length !== 512) {
      this.logger.error('Face service answered without a 512-d embedding');
      throw new ServiceUnavailableException(FACE_SERVICE_DOWN);
    }
    return {
      embedding: body.embedding,
      yaw: typeof body.yaw === 'number' ? body.yaw : null,
    };
  }
}
