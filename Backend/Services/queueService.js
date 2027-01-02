import { Queue, Worker } from "bullmq";
import Redis from "ioredis";

let connection;
let orderEventQueue;
let riderAssignmentQueue;

const getConnection = () => {
  if (!connection) {
    connection = new Redis(process.env.REDIS_URL || "redis://127.0.0.1:6379", {
      maxRetriesPerRequest: null,
      lazyConnect: true,
    });
  }
  return connection;
};

const isQueueEnabled = () => Boolean(process.env.REDIS_URL);

const getOrderEventQueue = () => {
  if (!orderEventQueue) orderEventQueue = new Queue("order-events", { connection: getConnection() });
  return orderEventQueue;
};

const getRiderAssignmentQueue = () => {
  if (!riderAssignmentQueue) riderAssignmentQueue = new Queue("rider-assignment", { connection: getConnection() });
  return riderAssignmentQueue;
};

export const enqueueOrderEvent = (event, orderId, payload = {}) => {
  if (!isQueueEnabled()) return Promise.resolve(null);
  return getOrderEventQueue().add(event, { orderId: String(orderId), ...payload }, {
    removeOnComplete: 1000,
    removeOnFail: 500,
  });
};

export const enqueueRiderAssignment = (orderId) => {
  if (!isQueueEnabled()) return Promise.resolve(null);
  return getRiderAssignmentQueue().add("assign-rider", { orderId: String(orderId) }, {
    removeOnComplete: 1000,
    removeOnFail: 500,
  });
};

export const startQueueWorkers = () => {
  if (!isQueueEnabled()) return;
  new Worker("order-events", async (job) => {
    console.log(JSON.stringify({
      level: "info",
      event: "queue.order-event",
      job: job.name,
      orderId: job.data.orderId,
    }));
  }, { connection: getConnection() });

  new Worker("rider-assignment", async (job) => {
    console.log(JSON.stringify({
      level: "info",
      event: "queue.rider-assignment",
      orderId: job.data.orderId,
    }));
  }, { connection: getConnection() });
};
