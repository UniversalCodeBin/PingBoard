import cors from "cors";
import express from "express";
import helmet from "helmet";
import config from "./config/index.js";
import { errorHandler, notFound } from "./middleware/errorHandler.js";
import requestLogger from "./middleware/requestLogger.js";
import routes from "./routes/index.js";

const app = express();

app.set("trust proxy", config.trustProxy);

app.use(helmet());
app.use(cors({ origin: config.clientOrigin }));
app.use(requestLogger);
app.use(express.json());
app.use("/api", routes);
app.use(notFound);
app.use(errorHandler);

export default app;
