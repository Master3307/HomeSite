import { lazy, memo, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router";
import twemoji from "@twemoji/api";
import { getCurrentAccount } from "/src/lib/account";
import { useAccountSettings } from "/src/lib/accountSettings";
import { CAT_NOTICE_EVENT, CAT_SAY_EVENT } from "/src/lib/lobbyCat";
import { catHomeLook, catState, catWhere } from "/src/lib/catPlace";
import { areaOf } from "/src/lib/pageArea";
import { enterCat } from "/src/lib/catEntrance";
import { watchAway } from "/src/lib/catAway";
import { fireworks } from "/src/lib/catEffects";
import { emote, heart, loadArt, party, setGameArt } from "/src/lib/catProps";
import { loadTodaysBirthdays } from "/src/lib/birthdays";
import { keyOf, moodFor } from "/src/lib/lobbyCatBrain/moods";
import { createLobbyCatBrain } from "/src/lib/lobbyCatBrain/brain";
import CatEmotesBar from "./CatEmotes";
import CatLoading from "./CatLoading";
import { useBubbleFollow } from "./useBubbleFollow";
import { useCatSpeech } from "./useCatSpeech";
import { BONGO_TAP_EVENT, loadLobbyStyle, loadWardrobe, textureUrl, useCatalog } from "/src/lib/bongo";
import { useImagesReady } from "/src/lib/bongoImages";
import { BongoCat, CAT_POSES } from "/src/components/bongo/BongoRender";
import { outfitLayers, unionBounds } from "/shared/bongo-design.mjs";
import { useUrlParam } from "/src/lib/urlState";
import { countPet, countTap, GOODBYE_KEY } from "/src/lib/members";
import { isCalm } from "/src/lib/catMoves";
import { purr } from "/src/lib/sounds";
import "/src/styles/LobbyCat.css";
import "/src/styles/bongo.css";

// Not drawn again with every tap of its paws.
const CatEmotes = memo(CatEmotesBar);
// Only editors open it; loaded on demand.
const LobbyWardrobe = lazy(() => import("/src/components/bongo/LobbyWardrobe"));
const OwnOutfit = lazy(() => import("./OwnOutfit"));

const CAT_WIDTH = 132;
const CAT_WIDTH_SMALL = 108;
const TAP_MS = 110;
const LOBBY_STYLE_EVENT = "homesite:lobby-style";
const CHRISTMAS_CLOTHES = new Set(["advent", "december", "christmas"]);

/*
 * The lobby cat wears what editors chose (server: services/lobbyStyle.cjs),
 * away from the cult's pages what its person chose (prefs.catOutfit),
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

  const { pathname } = useLocation();
  // At work on the cult's pages, in the same clothes for everyone.
  const atWork = areaOf(pathname) === "cult";
  // No Christmas clothes for those who switched Christmas off (Settings → Winter).
  const { prefs } = useAccountSettings();
  const plain = !prefs.winter.christmas && style?.usual && CHRISTMAS_CLOTHES.has(style.label);
  const outfit = (!atWork && prefs.catOutfit) || (plain && style.usual) || null;
  return { catalog, loading, atWork, style: useMemo(() => (outfit && style?.available ? { ...style, outfit } : style), [outfit, style]) };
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
  const { catalog, loading, atWork, style } = useLobbyLook();
  const available = Boolean(catalog && style?.available);
  const pictures = useMemo(
    () => (available ? ["up", "left", "right", "down"].flatMap((name) => outfitLayers(catalog, style.outfit, CAT_POSES[name])).map((layer) => textureUrl(catalog, layer.file)) : []),
    [available, catalog, style],
  );
  const drawable = useImagesReady(pictures) && available;
  // It keeps its clothes on until the next ones are there.
  const [outfit, setOutfit] = useState(null);
  if (drawable && outfit !== style.outfit) setOutfit(style.outfit);
  // It comes once the wheel in its place is gone; loaded already, there is no wheel.
  const [arrived, setArrived] = useState(drawable);
  const arrive = useCallback(() => setArrived(true), []);
  // When its pictures were asked for; never, if they were all there.
  const asked = useRef(Infinity);
  useEffect(() => {
    if (available) asked.current = performance.now();
  }, [available]);
  if (!available) return loading || (catalog && !style) ? <CatLoading width={props.width} /> : null;
  // Nothing starts before it can be seen: no entrance, no words, no taps.
  if (!outfit || !arrived) return <CatLoading width={props.width} ready={Boolean(outfit)} asked={asked} onEnd={arrive} />;
  return <BobbingCatCard catalog={catalog} outfit={outfit} atWork={atWork} {...props} />;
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

function BobbingCatCard({ catalog, outfit, atWork, width = null, bubble = "left", talk = true, idle = true, tap = true, flip = false, name = "", children = null }) {
  const { t } = useTranslation("lobby-code");
  const { t: tCat } = useTranslation("lobby-cat");
  const [pose, setPose] = useState("up");
  const [editor, setEditor] = useState(false);
  const [dressing, setDressing] = useState(false);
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

  const { box, scale, aboveLine } = useMemo(() => catShape(catalog, outfit, catWidth), [catalog, outfit, catWidth]);
  // How far its bongos hang down (a share of its width): its home seats it by that, also while it's away.
  const hang = (box.h * scale - aboveLine) / catWidth;
  useLayoutEffect(() => {
    document.documentElement.style.setProperty("--cat-hang", hang.toFixed(3));
    // The counters on /cult start next to it (cult.css).
    document.documentElement.style.setProperty("--cat-width", `${catWidth}px`);
  }, [hang, catWidth]);

  const entranceRef = useRef(null);
  const hitboxRef = useRef(null);
  const petRef = useRef(null);
  const animationRef = useRef(null);
  const bubbleRef = useRef(null);
  const parts = useCallback(() => ({ cat: entranceRef.current, stage: hitboxRef.current }), []);


  // Speech queue + the brain that decides what to say (lib/lobbyCatBrain).
  const speech = useCatSpeech();
  const { say, busy } = speech;
  // Without a bubble a question could never be answered.
  const ask = bubble === "off" ? never : speech.ask;
  const brainRef = useRef(null);
  const tCatRef = useRef(tCat);
  const nameRef = useRef(name);
  const awayRef = useRef(null);
  const birthdayRef = useRef(false);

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
      birthdays: () =>
        loadTodaysBirthdays().then((today) => {
          birthdayRef.current = today.ownBirthday;
          return today;
        }),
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

    const tick = talk ? setInterval(() => !awayRef.current?.isAway() && brain.tick(), BRAIN_TICK_MS) : null;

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
    return enterCat(entranceRef.current, hitboxRef.current, { onEntered: (kind) => brainRef.current?.entrance(kind), tap: setPose, dress: zombies.length ? dress : null, turn: catState().calls });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the cat appears
  }, []);
  setGameArt(catalog, textureUrl);
  // Where its emojis pop up: not on the bubble's side.
  const side = bubble === "right" ? -1 : 1;
  // Nobody there for a while: it falls asleep, or finds something to do (lib/catAway.js).
  useEffect(() => {
    if (!idle) return undefined;
    const away = watchAway(entranceRef.current, hitboxRef.current, { pose: setPose, side, notice: (type, detail) => brainRef.current?.notice(type, detail) });
    awayRef.current = away;
    return () => {
      awayRef.current = null;
      away.stop();
    };
  }, [idle, side]);
  const worn = useMemo(() => (guise ? { skin: guise } : outfit), [guise, outfit]);

  // Emoji in the bubble look like the rest of the site.
  const currentId = speech.current?.id;
  useEffect(() => {
    if (currentId && bubbleRef.current) twemoji.parse(bubbleRef.current, TWEMOJI_OPTIONS);
  }, [currentId]);
  // Some lines come with a face (lib/lobbyCatBrain/moods.js).
  const currentText = speech.current?.text;
  useEffect(() => {
    const key = currentId && keyOf(currentText);
    if (!key) return;
    const emoji = moodFor(key, { birthday: birthdayRef.current });
    if (!emoji) return;
    // Once the line has been read a bit, not together with it.
    const pause = new Promise((done) => setTimeout(done, 700 + Math.random() * 700));
    Promise.all([loadArt(emoji), pause]).then(() => {
      const stage = hitboxRef.current;
      if (!stage) return;
      emote(stage, emoji);
      if (key.startsWith("birthday.own")) party(stage);
      if (key.startsWith("context.newYear")) fireworks(entranceRef.current, stage, { count: 7, tap: setPose });
    });
  }, [currentId, currentText]);
  useBubbleFollow(hitboxRef, bubbleRef, bubble !== "off" && currentId, bubble);

  useEffect(() => {
    return () => {
      animationRef.current?.cancel();
      animationRef.current = null;
    };
  }, []);

  function petCat() {
    heart(hitboxRef.current);
    purr();
    countPet();
    brainRef.current?.pet();
  }

  /* Starts on the press, not on the click (which only comes when the button is let go). */
  function squish() {
    const element = petRef.current;

    if (
      !element ||
      isCalm()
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
      </div>
      {children}
      {idle && <CatEmotes catalog={catalog} parts={parts} bubble={bubble} pose={setPose} name={name} />}
      {(editor || !atWork) && (
        <button type="button" className="cat-button cat-button--dress" onClick={() => (atWork ? setWardrobeOpen(true) : setDressing(true))} title={atWork ? "Dress the lobby cat" : tCat("ui.dress", { name })} aria-label={atWork ? "Dress the lobby cat" : tCat("ui.dress", { name })}>
          <span className="material-symbols-outlined" aria-hidden="true">
            checkroom
          </span>
        </button>
      )}
      {dressing && (
        <Suspense fallback={null}>
          <OwnOutfit catalog={catalog} name={name} worn={outfit} onClose={() => setDressing(false)} />
        </Suspense>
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
