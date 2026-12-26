"use server";

import { revalidatePath } from "next/cache";
import { attempt } from "@/lib/result";
import { authorize } from "../auth/viewer";
import * as blog from "./service";

const refresh = () => revalidatePath("/blog", "layout");

export async function buildPlanAction() {
  return attempt(async () => {
    await authorize("blog.manage");
    const added = await blog.buildPlan();
    refresh();
    return added;
  });
}

export async function addKeywordAction(keyword: string, angle: string) {
  return attempt(async () => {
    await authorize("blog.manage");
    await blog.addKeyword(keyword, angle);
    refresh();
  });
}

export async function skipKeywordAction(id: string) {
  return attempt(async () => {
    await authorize("blog.manage");
    await blog.skipKeyword(id);
    refresh();
  });
}

/** "Write one now", step 1 of 2: research (about a minute). Returns the new post's id. */
export async function researchNowAction(keywordId?: string) {
  return attempt(async () => {
    await authorize("blog.manage");
    const id = await blog.researchNext(keywordId);
    refresh();
    return id;
  });
}

/** Step 2 of 2: write the article (a minute or two). */
export async function writeNowAction(id: string) {
  return attempt(async () => {
    await authorize("blog.manage");
    await blog.writePost(id);
    refresh();
  });
}

export async function retryPostAction(id: string) {
  return attempt(async () => {
    await authorize("blog.manage");
    await blog.retryPost(id);
    refresh();
  });
}

export async function savePostAction(id: string, changes: blog.PostChanges) {
  return attempt(async () => {
    await authorize("blog.manage");
    await blog.savePost(id, changes);
    refresh();
  });
}

export async function publishPostAction(id: string) {
  return attempt(async () => {
    await authorize("blog.manage");
    const warning = await blog.publishPost(id);
    refresh();
    return warning;
  });
}

export async function unpublishPostAction(id: string) {
  return attempt(async () => {
    await authorize("blog.manage");
    const warning = await blog.unpublishPost(id);
    refresh();
    return warning;
  });
}

export async function deletePostAction(id: string) {
  return attempt(async () => {
    await authorize("blog.manage");
    await blog.deletePost(id);
    refresh();
  });
}
