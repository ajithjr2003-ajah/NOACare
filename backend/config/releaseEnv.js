"use strict";

function validateMongoEnv(env = process.env) {

    const uri = String(env.MONGODB_URI || "").trim();

    const databaseName = String(
        env.MONGODB_DB_NAME || ""
    ).trim();

    if (!/^mongodb(?:\+srv)?:\/\//i.test(uri)) {
        throw new Error("Valid MONGODB_URI is required");
    }

    if (!/^[A-Za-z0-9_-]{1,63}$/.test(databaseName)) {
        throw new Error("Valid MONGODB_DB_NAME is required");
    }

    if (["admin", "local", "config"].includes(
        databaseName.toLowerCase()
    )) {
        throw new Error("Invalid application database");
    }

    return {
        uri,
        databaseName
    };
}

module.exports = {
    validateMongoEnv
};