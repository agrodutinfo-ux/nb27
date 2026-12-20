import { useEffect, useState } from "react";
import { api } from "./api";

// সবার জন্য খোলা সেটিংস (ফি, নিবন্ধনের ডেডলাইন ইত্যাদি) — একবার এনে সবাই ভাগ করে নেয়
let cache = null;
let inflight = null;

export function usePublicSettings() {
  const [s, setS] = useState(cache ? cache.data : null);
  useEffect(() => {
    let live = true;
    if (cache && Date.now() - cache.at < 15000) return undefined;
    if (!inflight) {
      inflight = api
        .getSettings()
        .then((r) => {
          if (r.ok) cache = { data: { ...r.data, _offset: (r.data.serverNow || Date.now()) - Date.now() }, at: Date.now() };
          return cache ? cache.data : null;
        })
        .catch(() => null)
        .finally(() => {
          inflight = null;
        });
    }
    inflight.then((d) => live && d && setS(d));
    return () => {
      live = false;
    };
  }, []);
  return s;
}

/** নিবন্ধন কি বন্ধ? (সার্ভারের ঘড়ি ধরে) */
export function isRegistrationClosed(s) {
  if (!s) return false;
  if (s.registrationClosed) return true;
  return !!s.registrationDeadlineMs && Date.now() + (s._offset || 0) > s.registrationDeadlineMs;
}
