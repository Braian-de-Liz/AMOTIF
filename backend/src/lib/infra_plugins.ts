import type { FastifyPluginAsync } from "fastify";
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { autenticarJWT } from "../hooks/JWT_verific.js";
import cookie from '@fastify/cookie';
import cors from '@fastify/cors'
import fastifyJwt from "@fastify/jwt";
import multipart from '@fastify/multipart';
import rate_limite from '@fastify/rate-limit';
import helmet from '@fastify/helmet';
import { COOKIE_SECRET, ORIGENS_PERMITIDAS, isProduction, secure_state, sameSite_state } from './config.enviriment.js';
import { health_route } from '../routers/health/health.js';
import { Dados_route } from '../routers/health/dados.js';
import { db_plugin, type Db } from './db.js';
import { verificar_origem } from '../hooks/verificar_origem.js';
import { Upload_Service, MAX_FILE_SIZE } from './upload.js';
import { globalErrorHandler } from './global_Error.js';
import { assertCpfConfig } from './cpf.js';
import { Plugin_Routes } from "../routers/plugin_routes.js";

if (!Bun.env.JWT_PASSWORD) {
    console.error("ERRO FATAL: A variável de ambiente JWT_PASSWORD não foi definida.");
    process.exit(1);
}

const JWT_SECRET: string = Bun.env.JWT_PASSWORD;

try {
    assertCpfConfig();
} catch (err) {
    console.error(`ERRO FATAL: ${(err as Error).message}`);
    process.exit(1);
}


/** `db` permite aos testes usar um banco em memória. */
const InfraPlugin: FastifyPluginAsync<{ db?: Db }> = async (Fastify, opcoes) => {

    await Fastify.register(swagger, {
        openapi: {
            info: {
                title: 'AMOTIF API',
                description: "Documentação da plataforma de colaboração musical AMOTIF",
                version: '1.0.0',
            },
            components: {
                securitySchemes: {
                    bearerAuth: {
                        type: 'http',
                        scheme: 'bearer',
                        bearerFormat: 'JWT',
                    },
                },
            },
        }
    });

    await Fastify.register(fastifyJwt, {
        secret: JWT_SECRET,
        sign: { expiresIn: '4h', iss: 'amotif-api', aud: 'amotif-client' },
        verify: { algorithms: ['HS256'], allowedIss: 'amotif-api', allowedAud: 'amotif-client' }
    });

    // Antes das rotas: os hooks do Fastify só valem para o que é registrado depois deles.
    await Fastify.register(helmet);

    Fastify.get('/', async () => {
        return { status: "online", app: "AMOTIF API", docs: "/docs" };
    });

    if (opcoes.db) Fastify.decorate('db', opcoes.db);
    else await Fastify.register(db_plugin);

    Fastify.setErrorHandler(globalErrorHandler);
    await Fastify.register(Upload_Service);

    await Fastify.register(cors, {
        origin: ORIGENS_PERMITIDAS,
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        credentials: true
    });
    Fastify.addHook("onRequest", verificar_origem);

    await Fastify.register(multipart, {
        limits: {
            fileSize: MAX_FILE_SIZE
        }
    });

    if (isProduction) {
        await Fastify.register(rate_limite, { max: 60, timeWindow: '1 minute', }); //só ativar em produção
    }


    await Fastify.register(cookie, {
        secret: COOKIE_SECRET,
        parseOptions: {
            sameSite: sameSite_state,
            secure: secure_state
        }
    });



    const DocsPlugin: FastifyPluginAsync = async (Fastify) => {
        Fastify.addHook("onRequest", autenticarJWT);
        await Fastify.register(swaggerUi, { routePrefix: '/docs' });
    };

    await Fastify.register(Dados_route);
    Fastify.register(health_route);
    await Fastify.register(Plugin_Routes, { prefix: '/api' });
    await Fastify.register(DocsPlugin);

}

export { InfraPlugin };