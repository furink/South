import net from 'net';
import type { TcpProbeResult, TcpProbeTarget } from '../../../shared/database';

const DEFAULT_TIMEOUT_MS = 2000;
const DEFAULT_CONCURRENCY = 5;

function probeSingleTarget(target: TcpProbeTarget, timeoutMs: number): Promise<TcpProbeResult> {
  const host = target.host.trim();
  if (!host || !Number.isInteger(target.port) || target.port <= 0 || target.port > 65535) {
    return Promise.resolve({
      candidateId: target.candidateId,
      reachable: false,
      latencyMs: 0,
      message: 'Inacessível ou requer VPN',
    });
  }

  const startedAt = Date.now();

  return new Promise<TcpProbeResult>((resolve) => {
    let settled = false;
    const socket = net.createConnection({ host, port: target.port });

    const finish = (reachable: boolean): void => {
      if (settled) return;
      settled = true;
      const latencyMs = Math.max(0, Date.now() - startedAt);
      socket.removeAllListeners();
      socket.destroy();
      resolve({
        candidateId: target.candidateId,
        reachable,
        latencyMs,
        message: reachable ? 'Acessível' : 'Inacessível ou requer VPN',
      });
    };

    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
  });
}

/**
 * Executa verificação TCP em lote preservando a ordem original dos alvos.
 * Concorrência máxima padrão: 5 conexões simultâneas; timeout padrão: 2000ms.
 */
export async function probeTcpTargets(
  targets: TcpProbeTarget[],
  options?: { timeoutMs?: number; concurrency?: number },
): Promise<TcpProbeResult[]> {
  if (targets.length === 0) return [];

  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const concurrency = Math.max(1, options?.concurrency ?? DEFAULT_CONCURRENCY);
  const results = new Array<TcpProbeResult>(targets.length);
  let nextIndex = 0;

  const worker = async (): Promise<void> => {
    while (nextIndex < targets.length) {
      const current = nextIndex;
      nextIndex += 1;
      results[current] = await probeSingleTarget(targets[current], timeoutMs);
    }
  };

  const workerCount = Math.min(concurrency, targets.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results;
}
