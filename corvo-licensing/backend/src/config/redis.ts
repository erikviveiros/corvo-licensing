import { createClient, RedisClientType } from "redis";

let redisClient: RedisClientType | null = null;

export async function getRedisClient(): Promise<RedisClientType | null> {
  if (!process.env.REDIS_URL) return null;
  if (redisClient?.isOpen) return redisClient;

  redisClient = createClient({ url: process.env.REDIS_URL });
  redisClient.on("error", (err) => console.error("Redis error:", err));

  await redisClient.connect();
  return redisClient;
}

export async function closeRedis(): Promise<void> {
  if (redisClient?.isOpen) await redisClient.quit();
}

export async function setRedis(key: string, value: string, ttlSeconds: number): Promise<void> {
  const client = await getRedisClient();
  if (client) await client.setEx(key, ttlSeconds, value);
}

export async function getRedis(key: string): Promise<string | null> {
  const client = await getRedisClient();
  return client ? client.get(key) : null;
}

export async function delRedis(key: string): Promise<void> {
  const client = await getRedisClient();
  if (client) await client.del(key);
}