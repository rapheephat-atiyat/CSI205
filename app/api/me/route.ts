import type { UserInput } from "@/lib/api-types";
import { requireUser } from "@/server/auth/current-user";
import { withHandler } from "@/server/http/handler";
import { readJson } from "@/server/http/request";
import { privateSuccess } from "@/server/http/response";
import { toProfile, updateMe } from "@/server/services/auth.service";

export const GET = withHandler(async (req) => {
    const user = await requireUser(req, { withWallet: true });
    return privateSuccess(toProfile(user));
});

export const PATCH = withHandler(async (req) => {
    const user = await requireUser(req);
    const input = await readJson<UserInput>(req);
    return privateSuccess(await updateMe(user.id, input));
}, ["users"]);
