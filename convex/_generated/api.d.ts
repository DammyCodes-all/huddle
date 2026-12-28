/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as batches from "../batches.js";
import type * as benchmark from "../benchmark.js";
import type * as decisions from "../decisions.js";
import type * as details from "../details.js";
import type * as discovery from "../discovery.js";
import type * as explore from "../explore.js";
import type * as guests from "../guests.js";
import type * as planWorker from "../planWorker.js";
import type * as planning from "../planning.js";
import type * as progress from "../progress.js";
import type * as solCheck from "../solCheck.js";
import type * as solProbe from "../solProbe.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  batches: typeof batches;
  benchmark: typeof benchmark;
  decisions: typeof decisions;
  details: typeof details;
  discovery: typeof discovery;
  explore: typeof explore;
  guests: typeof guests;
  planWorker: typeof planWorker;
  planning: typeof planning;
  progress: typeof progress;
  solCheck: typeof solCheck;
  solProbe: typeof solProbe;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
