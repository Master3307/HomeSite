import { ACCOUNT_API_URL, accountFetch } from "./account.js";

const GUEST_NAME_KEY = "homesite:lobbyGuestName";

export const LOBBY_LIMITS = { code: 100, description: 1000, name: 32 };

// The account API asks the bot for avatars and mention names; the static
// file written by /lobby-code is the fallback when it is unreachable.
const LOBBY_SOURCES = [`${ACCOUNT_API_URL}/discord/lobby`, "/lobby-code.json"];

export function getUpdatedDate(lobby) {
  if (!lobby) {
    return null;
  }

  if (typeof lobby.updatedAt === "string") {
    const date = new Date(lobby.updatedAt);

    if (!Number.isNaN(date.getTime())) {
      return date;
    }
  }

  if (
    lobby.updatedAtUnix !== null &&
    lobby.updatedAtUnix !== undefined &&
    Number.isFinite(Number(lobby.updatedAtUnix))
  ) {
    const date = new Date(Number(lobby.updatedAtUnix) * 1000);

    if (!Number.isNaN(date.getTime())) {
      return date;
    }
  }

  return null;
}

/** The current lobby code: `{ data }`, or `{ status }` when no source answered. */
export async function fetchLobby(signal) {
  let lastStatus = null;

  for (const url of LOBBY_SOURCES) {
    try {
      const response = await fetch(url, { cache: "no-store", signal });

      if (!response.ok) {
        lastStatus = response.status;
        continue;
      }

      return { data: await response.json() };
    } catch (error) {
      if (error.name === "AbortError") throw error;
    }
  }

  return { status: lastStatus };
}

/**
 * Submits a lobby code through the account API and the bot. The server
 * decides from the session whether it is posted right away or sent to the
 * moderators for approval: resolves to `{ status: "posted" | "pending" }`.
 */
export async function submitLobbyCode({ code, description, guestName }) {
  let response;

  try {
    response = await accountFetch("/discord/lobby", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, description, guestName }),
    });
  } catch {
    throw new Error("The server is unreachable right now. Please try again later.");
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(data?.error || `Submitting failed (${response.status}).`);
  }

  return data;
}

export function getSavedGuestName() {
  try {
    return localStorage.getItem(GUEST_NAME_KEY) || "";
  } catch {
    return "";
  }
}

export function saveGuestName(name) {
  try {
    localStorage.setItem(GUEST_NAME_KEY, name);
  } catch {
    // Storage blocked: the name just isn't remembered.
  }
}
