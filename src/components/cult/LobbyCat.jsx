import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import twemoji from "@twemoji/api";
import { getCurrentAccount } from "/src/lib/account";
import { CAT_NOTICE_EVENT, CAT_SAY_EVENT } from "/src/lib/lobbyCat";
import { catHomeLook, catWhere } from "/src/lib/catPlace";
import { enterCat } from "/src/lib/catEntrance";
import { watchForSnow } from "/src/lib/snowCat";
import { createLobbyCatBrain } from "/src/lib/lobbyCatBrain/brain";
import { useBubbleFollow } from "./useBubbleFollow";
import { useCatSpeech } from "./useCatSpeech";
import { BONGO_TAP_EVENT, loadLobbyStyle, loadWardrobe, textureUrl, useCatalog } from "/src/lib/bongo";
import { BongoCat } from "/src/components/bongo/BongoRender";
import { outfitLayers, unionBounds } from "/shared/bongo-design.mjs";
import { useUrlParam } from "/src/lib/urlState";
import { countPet, countTap, GOODBYE_KEY } from "/src/lib/members";
import "/src/styles/LobbyCat.css";
import "/src/styles/bongo.css";

// Only editors open it; loaded on demand.
const LobbyWardrobe = lazy(() => import("/src/components/bongo/LobbyWardrobe"));

const CAT_WIDTH = 132;
const CAT_WIDTH_SMALL = 108;
const TAP_MS = 110;
const MAX_HEARTS = 12;
const LOBBY_STYLE_EVENT = "homesite:lobby-style";

/*
 * The lobby cat wears what editors chose (server: services/lobbyStyle.cjs)
 * and taps along with every click and key press on the site, left, right,
 * left … (lib/bongo.js installBongoTap). Without imported game assets the
 * cat isn't shown at all.
 */
function useLobbyLook() {
  const { catalog, loading } = useCatalog();
  const [style, setStyle] = useState(null);

  const refresh = useCallback(() => {
    loadLobbyStyle()
      .then(setStyle)
      .catch(() => setStyle((current) => current ?? { available: false }));
  }, []);

  useEffect(() => {
    if (!catalog) return undefined;
    refresh();
    const onChange = (event) => (event.detail ? setStyle({ available: true, ...event.detail }) : refresh());
    window.addEventListener(LOBBY_STYLE_EVENT, onChange);
    // Look again every few minutes (another editor may change it).
    const poll = setInterval(refresh, 5 * 60_000);
    return () => {
      window.removeEventListener(LOBBY_STYLE_EVENT, onChange);
      clearInterval(poll);
    };
  }, [catalog, refresh]);

  // A random look or a temporary outfit ends at a known moment.
  useEffect(() => {
    if (!style?.until) return undefined;
    const wait = Math.max(1000, Math.min(style.until - Date.now() + 500, 2 ** 31 - 1));
    const timer = setTimeout(refresh, wait);
    return () => clearTimeout(timer);
  }, [style, refresh]);

  return { catalog, loading, style };
}

const TWEMOJI_OPTIONS = {
  base: "/twemoji/",
  folder: "svg",
  ext: ".svg",
  className: "discord-emoji",
};

const BRAIN_TICK_MS = 5_000;

/** Whether the lobby cat can show at all (Bongo Cat assets imported, a look set). */
export function useLobbyCatAvailable() {
  const { catalog, loading, style } = useLobbyLook();
  return { available: Boolean(catalog && style?.available), loading: loading || (catalog && !style) };
}

/*
 * The lobby cat (drawn by SiteCat.jsx, once for the whole site), with options:
 *   width    px of the cat (the /cult default when left out)
 *   bubble   left | right | above | off: where the speech bubble shows
 *   talk     false: it doesn't start talking by itself (petting still answers)
 *   idle     false: no idle bobbing
 *   tap      false: it doesn't tap along with clicks and keys (and counts none)
 *   flip     it faces the other way
 *   name     what the person calls it
 *   children more buttons on it
 */
export function LobbyCatView(props) {
  const { catalog, style } = useLobbyLook();
  if (!catalog || !style?.available) return null;
  return <BobbingCatCard catalog={catalog} outfit={style.outfit} {...props} />;
}

/** A still picture of it (the dash widget's preview): nothing to pet, no taps counted. */
export function LobbyCatStill({ width = CAT_WIDTH, flip = false, children = null }) {
  const { catalog, style } = useLobbyLook();
  if (!catalog || !style?.available) return null;
  const { box, scale, aboveLine } = catShape(catalog, style.outfit, width);
  return (
    <div className={`lobby-cat-wrap lobby-cat-wrap--still${flip ? " lobby-cat-wrap--flip" : ""}`} style={{ "--lobby-cat-width": `${width}px`, "--lobby-cat-height": `${aboveLine}px`, "--lobby-cat-full": `${Math.round(box.h * scale)}px`, width, height: aboveLine }}>
      <div className="cat-hitbox">
        <div className="cat-idle-animation">
          <BongoCat catalog={catalog} outfit={style.outfit} width={width} box={box} className="bobbing-cat" />
        </div>
      </div>
      {children}
    </div>
  );
}

// The cat's body rests on the line; the bongos (and tapping paws) hang in front of the card.
function catShape(catalog, outfit, catWidth) {
  const allLayers = ["up", "left", "right"].flatMap((name) =>
    outfitLayers(catalog, outfit, name === "up" ? {} : { [name]: "down" }),
  );
  const box = unionBounds(catalog, allLayers);
  const skinBody = unionBounds(catalog, outfitLayers(catalog, { skin: outfit?.skin }, {}));
  const scale = catWidth / box.w;
  const aboveLine = Math.max(10, (skinBody.y + skinBody.h - box.y) * scale - 6 * scale);
  return { box, scale, aboveLine };
}

const never = () => false;

const GOODBYE_LINES = [
  "Oh… you're leaving for good? 😿",
  "I'll miss you. Even though I won't remember you at all. That's how it works now.",
  "Goodbye, stranger. Take care out there. 🐾",
];

function BobbingCatCard({ catalog, outfit, width = null, bubble = "left", talk = true, idle = true, tap = true, flip = false, name = "", children = null }) {
  const { t } = useTranslation("lobby-code");
  const { t: tCat } = useTranslation("lobby-cat");
  const [pose, setPose] = useState("up");
  const [editor, setEditor] = useState(false);
  // ?lobby=wardrobe (or wardrobe-auto, its second tab): the wardrobe, for FDC editors.
  const [lobbyParam, setLobbyParam] = useUrlParam("lobby");
  const wardrobeOpen = Boolean(lobbyParam?.startsWith("wardrobe"));
  const setWardrobeOpen = (open) => setLobbyParam(open ? "wardrobe" : null);
  const [small, setSmall] = useState(() => window.matchMedia("(max-width: 900px)").matches);

  useEffect(() => {
    const query = window.matchMedia("(max-width: 900px)");
    const onChange = () => setSmall(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  const catWidth = width ?? (small ? CAT_WIDTH_SMALL : CAT_WIDTH);

  // Tap along with every click / key press on the site.
  useEffect(() => {
    if (!tap) return undefined;
    let timer = null;
    const onTap = (event) => {
      clearTimeout(timer);
      countTap();
      setPose(event.detail?.side === "right" ? "right" : "left");
      timer = setTimeout(() => setPose("up"), TAP_MS);
    };
    window.addEventListener(BONGO_TAP_EVENT, onTap);
    return () => {
      window.removeEventListener(BONGO_TAP_EVENT, onTap);
      clearTimeout(timer);
    };
  }, [tap]);

  // FDC editors can dress the cat.
  useEffect(() => {
    let alive = true;
    getCurrentAccount()
      .then((account) => (account ? loadWardrobe() : null))
      .then((wardrobe) => alive && setEditor(Boolean(wardrobe)))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const { box, scale, aboveLine } = catShape(catalog, outfit, catWidth);
  // How far its bongos hang down (a share of its width): its home seats it by that, also while it's away.
  const hang = (box.h * scale - aboveLine) / catWidth;
  useLayoutEffect(() => document.documentElement.style.setProperty("--cat-hang", hang.toFixed(3)), [hang]);

  const hitboxRef = useRef(null);
  const petRef = useRef(null);
  const animationRef = useRef(null);
  const bubbleRef = useRef(null);

  const heartIdRef = useRef(0);
  const heartTimersRef = useRef(new Set());
  const [hearts, setHearts] = useState([]);

  // Speech queue + the brain that decides what to say (lib/lobbyCatBrain).
  const speech = useCatSpeech();
  const { say, busy } = speech;
  // Without a bubble a question could never be answered.
  const ask = bubble === "off" ? never : speech.ask;
  const brainRef = useRef(null);
  const tCatRef = useRef(tCat);
  const nameRef = useRef(name);
  const entranceRef = useRef(null);

  useEffect(() => {
    tCatRef.current = tCat;
    nameRef.current = name;
  });

  useEffect(() => {
    const brain = createLobbyCatBrain({
      getT: () => tCatRef.current,
      getSelf: () => ({ name: nameRef.current, where: catWhere(), home: catHomeLook() }),
      speak: say,
      ask,
      isBusy: busy,
    });
    brainRef.current = brain;

    let active = true;
    // Right after someone deleted their account (CultSettings): a sad goodbye instead of a greeting.
    let goodbye = false;
    try {
      goodbye = sessionStorage.getItem(GOODBYE_KEY) === "1";
      sessionStorage.removeItem(GOODBYE_KEY);
    } catch {
      // storage blocked
    }
    if (goodbye) {
      say(GOODBYE_LINES);
    } else if (talk) {
      getCurrentAccount()
        .catch(() => null)
        .then((account) => {
          if (active) brain.arrive(account);
        });
    }

    const tick = talk ? setInterval(() => brain.tick(), BRAIN_TICK_MS) : null;

    function onSay(event) {
      if (event.detail?.text) say([event.detail.text]);
    }
    window.addEventListener(CAT_SAY_EVENT, onSay);

    function onNotice(event) {
      if (event.detail?.type) brain.notice(event.detail.type, event.detail.detail);
    }
    window.addEventListener(CAT_NOTICE_EVENT, onNotice);

    return () => {
      active = false;
      clearInterval(tick);
      window.removeEventListener(CAT_SAY_EVENT, onSay);
      window.removeEventListener(CAT_NOTICE_EVENT, onNotice);
      brain.dispose();
      brainRef.current = null;
    };
  }, [say, ask, busy, talk]);

  // For its zombie entrance: any skin the import calls a zombie and nothing else on, until it's over.
  const [guise, setGuise] = useState(null);
  useLayoutEffect(() => {
    const zombies = catalog.items.filter((item) => item.slot === "skin" && /zombie/i.test(item.name));
    const dress = async (on) => {
      if (!on) return setGuise(null);
      const { id, layers } = zombies[Math.floor(Math.random() * zombies.length)];
      const pictures = [layers.left, layers.right].map((file) => Object.assign(new Image(), { src: textureUrl(catalog, file) }).decode().catch(() => {}));
      await Promise.race([Promise.all(pictures), new Promise((done) => setTimeout(done, 3000))]);
      setGuise(id);
    };
    return enterCat(entranceRef.current, hitboxRef.current, { onEntered: (kind) => brainRef.current?.entrance(kind), tap: setPose, dress: zombies.length ? dress : null });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the cat appears
  }, []);
  // Nobody there for a while: in winter it builds a snow cat (lib/snowCat.js), away from its bubble.
  useEffect(() => {
    if (!idle) return undefined;
    return watchForSnow(entranceRef.current, hitboxRef.current, {
      tap: setPose,
      prefer: bubble === "right" ? -1 : 1,
      onBack: () => brainRef.current?.notice("snowcat"),
      onHit: (hits) => brainRef.current?.notice("snowcat-hit", { hits }),
    });
  }, [idle, bubble]);
  const worn = useMemo(() => (guise ? { skin: guise } : outfit), [guise, outfit]);

  // Emoji in the bubble look like the rest of the site.
  const currentId = speech.current?.id;
  useEffect(() => {
    if (currentId && bubbleRef.current) twemoji.parse(bubbleRef.current, TWEMOJI_OPTIONS);
  }, [currentId]);
  useBubbleFollow(hitboxRef, bubbleRef, bubble !== "off" && currentId, bubble);

  useEffect(() => {
    const heartTimers = heartTimersRef.current;

    return () => {
      animationRef.current?.cancel();
      animationRef.current = null;

      heartTimers.forEach(clearTimeout);
      heartTimers.clear();
    };
  }, []);

  function createHeart() {
    const hitbox = hitboxRef.current;

    if (!hitbox) {
      return;
    }

    const rect = hitbox.getBoundingClientRect();
    const id = heartIdRef.current++;

    const heart = {
      id,
      x: rect.width * (0.2 + Math.random() * 0.6),
      y: rect.height * 0.3,
      drift: 0,
      rotation: 0,
    };

    setHearts((current) => [...current.slice(1 - MAX_HEARTS), heart]);

    const timer = setTimeout(() => {
      setHearts((current) => current.filter((item) => item.id !== id));
      heartTimersRef.current.delete(timer);
    }, 2700);

    heartTimersRef.current.add(timer);
  }

  function petCat() {
    createHeart();
    countPet();
    brainRef.current?.pet();
  }

  /* Starts on the press, not on the click (which only comes when the button is let go). */
  function squish() {
    const element = petRef.current;

    if (
      !element ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    // Continue from the visible pose when clicked repeatedly.
    const currentTransform = getComputedStyle(element).transform;
    const startingTransform =
      currentTransform === "none" ? "scale(1, 1)" : currentTransform;

    animationRef.current?.cancel();

    const animation = element.animate(
      [
        {
          transform: startingTransform,
          offset: 0,
          easing: "linear",
        },
        // Down fast and straight up again (no pause at the bottom): petting quickly keeps it bouncing.
        {
          transform: "scale(1.1, 0.76)",
          offset: 0.13,
          easing: "cubic-bezier(0.2, 0.7, 0.4, 1)",
        },
        {
          transform: "scale(0.99, 1.025)",
          offset: 0.55,
          easing: "cubic-bezier(0.35, 0, 0.55, 1)",
        },
        {
          transform: "scale(1, 1)",
          offset: 1,
        },
      ],
      {
        duration: 380,
        iterations: 1,
        fill: "none",
      },
    );

    animationRef.current = animation;

    animation.onfinish = () => {
      if (animationRef.current === animation) {
        animationRef.current = null;
      }
    };
  }

  function handleKeyDown(event) {
    if (event.key !== "Enter" && event.key !== " ") {
      return;
    }

    event.preventDefault();

    if (!event.repeat) {
      squish();
      petCat();
    }
  }

  return (
    <div
      className={["lobby-cat-wrap", !idle && "lobby-cat-wrap--still", flip && "lobby-cat-wrap--flip"].filter(Boolean).join(" ")}
      style={{ "--lobby-cat-width": `${catWidth}px`, "--lobby-cat-height": `${aboveLine}px`, "--lobby-cat-full": `${Math.round(box.h * scale)}px`, width: catWidth, height: aboveLine }}
    >
      <span className="visually-hidden" aria-live="polite">
        {speech.current?.text ?? ""}
      </span>

      {/* Outside the hitbox: answer buttons can't live inside a button. */}
      {speech.current && bubble !== "off" && (
        <div
          key={speech.current.id}
          ref={bubbleRef}
          className={[
            "cat-speech",
            bubble !== "left" && `cat-speech--${bubble}`,
            speech.current.leaving && "cat-speech--leaving",
            speech.current.choices && "cat-speech--ask",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          <p className="cat-speech__text">{speech.current.text}</p>

          {speech.current.choices && (
            <div className="cat-speech__choices" role="group" aria-label={speech.current.text}>
              {speech.current.choices.map((choice, index) => (
                <button
                  key={choice.id}
                  type="button"
                  className="cat-speech__choice"
                  style={{ "--i": index }}
                  disabled={speech.current.leaving}
                  onClick={() => speech.answer(speech.current.id, choice.id)}
                >
                  <span aria-hidden="true">{choice.emoji}</span>
                  {choice.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div
        ref={hitboxRef}
        className="cat-hitbox"
        role="button"
        tabIndex={0}
        aria-label={t("petCatLabel", { name })}
        onClick={(event) => {
          // Screen readers click without pressing first.
          if (event.detail === 0) squish();
          petCat();
        }}
        onKeyDown={handleKeyDown}
        // Lingering on the cat without petting it gets a little tease.
        onPointerEnter={(event) => event.pointerType === "mouse" && brainRef.current?.hover(true)}
        onPointerLeave={() => brainRef.current?.hover(false)}
        onPointerDown={(event) => {
          brainRef.current?.hover(false);
          if (event.isPrimary && event.button === 0) squish();
        }}
      >
        <div ref={entranceRef} className="cat-entrance">
          <div className="cat-idle-animation">
            <div ref={petRef} className="cat-pet-animation">
              <BongoCat catalog={catalog} outfit={worn} pose={pose} width={catWidth} box={box} className="bobbing-cat" />
            </div>
          </div>
        </div>

        {/* Outside the squishing wrappers, so hearts don't distort. */}
        <div className="cat-hearts" aria-hidden="true">
          {hearts.map((heart) => (
            <span
              key={heart.id}
              className="cat-heart-position"
              style={{
                left: heart.x,
                top: heart.y,
                "--heart-drift": `${heart.drift}px`,
                "--heart-rotation": `${heart.rotation}deg`,
              }}
            >
              <img
                src="/img/bongo-cat/sparkly.svg"
                className="cat-petting-heart"
                alt=""
                draggable={false}
              />
            </span>
          ))}
        </div>
      </div>
      {children}
      {editor && (
        <button type="button" className="cat-button cat-button--dress" onClick={() => setWardrobeOpen(true)} title="Dress the lobby cat">
          <span className="material-symbols-outlined" aria-hidden="true">
            checkroom
          </span>
          <span className="visually-hidden">Dress the lobby cat</span>
        </button>
      )}
      {wardrobeOpen && editor && (
        <Suspense fallback={null}>
          <LobbyWardrobe
            catalog={catalog}
            onClose={() => setWardrobeOpen(false)}
            onChanged={(current) => window.dispatchEvent(new CustomEvent(LOBBY_STYLE_EVENT, { detail: current }))}
          />
        </Suspense>
      )}
    </div>
  );
}
