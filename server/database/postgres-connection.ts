export function getPostgresConnection(databaseUrl: string) {
    const ca = process.env.DATABASE_SSL_CA?.trim();
    if (!ca) return { connectionString: databaseUrl };

    const url = new URL(databaseUrl);
    // node-postgres replaces the SSL options when it parses these URL parameters.
    url.searchParams.delete("ssl");
    url.searchParams.delete("sslmode");
    url.searchParams.delete("sslrootcert");

    return {
        connectionString: url.toString(),
        ssl: { ca, rejectUnauthorized: true },
    };
}
