"use strict";

const {
    MongoClient,
    ServerApiVersion
} = require("mongodb");

const {
    validateMongoEnv
} = require("./releaseEnv");

let client = null;
let database = null;
let pending = null;

async function connectMongo() {

    if (database) return database;
    if (pending) return pending;

    const config = validateMongoEnv();

    const candidate = new MongoClient(config.uri, {
        maxPoolSize: 20,
        minPoolSize: 0,
        maxIdleTimeMS: 60000,
        serverSelectionTimeoutMS: 10000,
        connectTimeoutMS: 10000,
        retryWrites: true,
        retryReads: true,
        serverApi: {
            version: ServerApiVersion.v1
        }
    });

    client = candidate;

    pending = (async () => {

        try {

            await candidate.connect();

            const db = candidate.db(
                config.databaseName
            );

            await db.command({ ping: 1 });

            database = db;

            return database;

        } catch (error) {

            await candidate.close().catch(() => {});

            client = null;
            database = null;

            throw error;

        } finally {
            pending = null;
        }

    })();

    return pending;
}

function getMongoDb() {

    if (!database) {
        throw new Error("MongoDB is not initialized");
    }

    return database;
}

function getMongoClient() {

    if (!client || !database) {
        throw new Error("MongoDB is not initialized");
    }

    return client;
}

async function closeMongo() {

    if (pending) {
        await pending.catch(() => {});
    }

    const activeClient = client;

    client = null;
    database = null;

    if (activeClient) {
        await activeClient.close();
    }
}

module.exports = {
    connectMongo,
    getMongoDb,
    getMongoClient,
    closeMongo
};