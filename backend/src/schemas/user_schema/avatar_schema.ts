import { Type } from '@sinclair/typebox';
import { Error_schema } from '../error/erro_schema.js';

const avatar_schema = {
    schema: {
        tags: ['usuario'],
        description: 'Atualiza a foto de perfil (avatar) do usuário',
        security: [{ bearerAuth: [] }],
        body: Type.Object({
            avatar_url: Type.Union([
                Type.String({ maxLength: 200000 }),
                Type.Null()
            ])
        }),
        params: Type.Object({
            id: Type.String({ format: 'uuid' })
        }),
        response: {
            200: Type.Object({
                status: Type.String(),
                mensagem: Type.String(),
                avatar_url: Type.Union([Type.String(), Type.Null()])
            }),
            ...Error_schema
        }
    }
};

export { avatar_schema };
