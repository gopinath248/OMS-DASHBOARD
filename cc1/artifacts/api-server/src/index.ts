import "./load-env";

const { initializeDatabase } = await import("@workspace/db");
const { default: app } = await import("./app");
const { logger } = await import("./lib/logger");

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

if (process.env.RUN_DATABASE_INIT !== "false") {
  await initializeDatabase();
}

if (process.env.SUPER_ADMIN_USERNAME || process.env.SUPER_ADMIN_PASSWORD) {
  try {
    const { bootstrapSuperAdmin } = await import("./bootstrap-superadmin");
    await bootstrapSuperAdmin();
  } catch (err) {
    logger.error({ err }, "Super Admin auto-bootstrap failed");
    throw err;
  } finally {
    delete process.env.SUPER_ADMIN_USERNAME;
    delete process.env.SUPER_ADMIN_PASSWORD;
    delete process.env.SUPER_ADMIN_FULL_NAME;
    delete process.env.SUPER_ADMIN_EMAIL;
  }
}

const host = process.env.HOST ?? "0.0.0.0";
app.listen(port, host, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ host, port }, "Server listening");
});
