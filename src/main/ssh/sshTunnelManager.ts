import fs from 'fs/promises';
import net from 'net';
import { Client as SshClient, type ConnectConfig } from 'ssh2';
import type { ResolvedEndpoint, SshConfig } from '../../shared/database';

export interface ActiveSshTunnel {
  localEndpoint: ResolvedEndpoint;
  close(): Promise<void>;
}

export interface TunnelOpener {
  openTunnel(
    sshConfig: SshConfig,
    sshSecret: string,
    targetHost: string,
    targetPort: number,
  ): Promise<ActiveSshTunnel>;
}

const SSH_TIMEOUT_MS = 10_000;

/**
 * Gerenciador de túneis SSH locais para encaminhamento de tráfego aos bancos de dados.
 */
export class SshTunnelManager implements TunnelOpener {
  async openTunnel(
    sshConfig: SshConfig,
    sshSecret: string,
    targetHost: string,
    targetPort: number,
  ): Promise<ActiveSshTunnel> {
    const connectConfig: ConnectConfig = {
      host: sshConfig.host,
      port: sshConfig.port,
      username: sshConfig.username,
      readyTimeout: SSH_TIMEOUT_MS,
    };

    if (sshConfig.authMethod === 'privateKey') {
      if (!sshConfig.privateKeyPath) {
        throw new Error('Caminho da chave privada SSH não informado.');
      }
      try {
        connectConfig.privateKey = await fs.readFile(sshConfig.privateKeyPath, 'utf8');
      } catch {
        throw new Error('Não foi possível ler o arquivo de chave privada SSH informado.');
      }
      if (sshSecret) {
        connectConfig.passphrase = sshSecret;
      }
    } else {
      connectConfig.password = sshSecret;
    }

    const sshClient = new SshClient();
    const activeSockets = new Set<net.Socket>();
    const server = net.createServer((socket) => {
      activeSockets.add(socket);
      socket.on('close', () => {
        activeSockets.delete(socket);
      });

      sshClient.forwardOut(
        '127.0.0.1',
        socket.remotePort ?? 0,
        targetHost,
        targetPort,
        (err, stream) => {
          if (err) {
            socket.destroy();
            return;
          }
          socket.pipe(stream).pipe(socket);
          socket.on('error', () => {
            stream.end();
          });
          stream.on('error', () => {
            socket.destroy();
          });
        },
      );
    });

    await new Promise<void>((resolve, reject) => {
      let settled = false;

      const fail = (message: string): void => {
        if (settled) return;
        settled = true;
        sshClient.end();
        server.close();
        reject(new Error(message));
      };

      sshClient.once('ready', () => {
        server.listen(0, '127.0.0.1', () => {
          if (settled) return;
          settled = true;
          resolve();
        });
      });

      sshClient.once('error', (err) => {
        const msg = err.message || '';
        if (msg.includes('All configured authentication methods failed')) {
          fail('Falha na autenticação do túnel SSH. Verifique usuário, senha ou chave.');
          return;
        }
        if (msg.includes('Timed out') || msg.includes('ETIMEDOUT')) {
          fail('Tempo esgotado ao conectar no servidor SSH.');
          return;
        }
        fail('Não foi possível estabelecer o túnel SSH para o servidor informado.');
      });

      server.once('error', () => {
        fail('Não foi possível abrir porta local para o túnel SSH.');
      });

      sshClient.connect(connectConfig);
    });

    const address = server.address();
    if (!address || typeof address === 'string') {
      sshClient.end();
      server.close();
      throw new Error('Falha ao obter endereço local do túnel SSH.');
    }

    const localEndpoint: ResolvedEndpoint = {
      host: '127.0.0.1',
      port: address.port,
    };

    return {
      localEndpoint,
      close: async (): Promise<void> => {
        for (const socket of activeSockets) {
          socket.destroy();
        }
        activeSockets.clear();
        await new Promise<void>((resolve) => {
          server.close(() => resolve());
        });
        sshClient.end();
      },
    };
  }
}
