import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { verificar_autor_ou_dono_layer } from '../../hooks/verificar_dono_layer.js';
import {
    create_branch_schema,
    list_branches_schema,
    switch_branch_schema,
    merge_branch_schema,
    delete_branch_schema
} from "../../schemas/versions/branch_schemas.js";
import {
    createBranch,
    listBranches,
    switchBranch,
    mergeBranch,
    deleteBranch
} from "../../services/branchService.js";

const branch_route: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);
    Fastify.addHook("preHandler", verificar_autor_ou_dono_layer);

    Fastify.post("/layer/:id/branches", create_branch_schema, async (request, reply) => {
        const { id } = request.params;
        const { nome, baseVersionId } = request.body;
        const userId = request.user.id;

        const branch = await createBranch(Fastify.db, {
            nome,
            camadaId: id,
            baseVersionId,
            userId
        });

        return reply.status(201).send({
            status: "sucesso",
            branch
        });
    });

    Fastify.get("/layer/:id/branches", list_branches_schema, async (request, reply) => {
        const { id } = request.params;

        const branches = await listBranches(Fastify.db, id);

        return reply.status(200).send({
            status: "sucesso",
            branches
        });
    });

    Fastify.patch("/layer/:id/switch-branch/:branchId", switch_branch_schema, async (request, reply) => {
        const { id, branchId } = request.params;

        const headVersion = await switchBranch(Fastify.db, {
            camadaId: id,
            branchId
        });

        return reply.status(200).send({
            status: "sucesso",
            mensagem: "Branch trocada com sucesso",
            versao: {
                id: headVersion.id,
                versionNumber: headVersion.versionNumber,
                createdAt: headVersion.createdAt.toISOString()
            }
        });
    });

    Fastify.post("/layer/:id/branches/:branchId/merge", merge_branch_schema, async (request, reply) => {
        const { id, branchId } = request.params;
        const { mensagem } = request.body;
        const userId = request.user.id;

        const mergeVersion = await mergeBranch(Fastify.db, {
            camadaId: id,
            branchId,
            userId,
            mensagem
        });

        return reply.status(200).send({
            status: "sucesso",
            mensagem: "Merge realizado com sucesso",
            versao: {
                id: mergeVersion.id,
                versionNumber: mergeVersion.versionNumber,
                createdAt: mergeVersion.createdAt.toISOString()
            }
        });
    });

    Fastify.delete("/layer/:id/branches/:branchId", delete_branch_schema, async (request, reply) => {
        const { id, branchId } = request.params;
        const userId = request.user.id;

        await deleteBranch(Fastify.db, id, branchId, userId);

        return reply.status(200).send({
            status: "sucesso",
            mensagem: "Branch excluída com sucesso"
        });
    });
};

export { branch_route };