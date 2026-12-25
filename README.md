# Swipe view

Shows the photos, GIFs and videos of the web page you have open, one per screen, without the ads. Swipe up for the next one, and sideways through a gallery.

## Install

1. Install the [Tampermonkey](https://www.tampermonkey.net/) add-on in Firefox, on Android or on a computer.
2. Open [swipe-view.user.js](https://raw.githubusercontent.com/JokahInDahDeck/swipe-view/main/swipe-view.user.js) and tap Install.
3. Open a page with pictures and tap the round pink button.

New versions install by themselves, usually within a day. To get one sooner, open the link in step 2 again. When a version may read one more picture hosting site, Tampermonkey asks you to tap Update once.

## Good to know

- It works on the page you have open. Nothing is sent to a server of its own.
- What you save and your settings stay in Tampermonkey, in your browser.
- Your full Saved list shows on [a page of its own](https://jokahindahdeck.github.io/swipe-view/saved.html), which you can open from the Tampermonkey menu. There you can also sort saved posts into folders. The page itself is empty: the list comes from your own browser and is not sent anywhere.
- While you search, posts on the page may be opened in the background, a few at a time, to read their tags.
- When a post only has a small preview, its page on the same site may be read once to find the full picture. You can turn this off in the settings.
- When a preview leads to a picture hosting site, that site's page may be read for the full picture. Only the sites named at the top of the script can be read, without cookies.
- AI tags are off until you turn them on in the Tampermonkey menu. A small AI ([ai/tags-1.bin](ai/tags-1.bin), 12 MB, [licenses](ai/LICENSES.txt)) then runs on your own device and names what is in the pictures, so you can search pictures without words. No picture is sent anywhere. The tags are kept only with posts you save.
- Search shows sure results first. Less certain ones wait behind "Show maybes".
- An AI tag is wrong? Tap it twice to take it off that post. On the website it comes back at your next visit, because a missing tag could tell the site that you saved the post. On your Saved page it stays off.
- The AI doesn't start in Firefox 153 ESR, the slower-moving edition for computers. It works in Firefox 162.
- After you call the same AI tag wrong three times on a website, the AI gets stricter with that tag there.
- Your own tags: on your Saved page, tap My tags. Mark example posts, and the AI looks for more like them. It finds similar scenes and can't tell poses apart, so its finds are only maybes until you mark them Yes. For posts that a website marks as adult there is a separate list that you put on yourself. Your own tags are never learned from those pictures or guessed on them. If AI tags are on, those pictures still get ordinary AI tags.
- A passcode locks your own tags. It is never stored, so if you forget it, these tags are gone. Your saved posts and folders stay.
- Own tags can also show on websites, as a symbol without a name. Turn that on for each site in the Tampermonkey menu, and keep your Saved page open and unlocked in another tab.
- To use a phone and a computer, tap Save a backup file under My tags on one, and Bring in a backup file on the other. The file is locked with your passcode, and both sides are merged. If a device's clock was ahead when you saved a post, that post can come back after you remove it on the other device.
