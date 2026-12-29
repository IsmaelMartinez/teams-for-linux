"use strict";

/**
 * Reply on Double Click Browser Tool
 *
 * Double-clicking the empty space beside a chat message replies with a quote to
 * that message and briefly highlights its row, the way other chat apps work.
 * Only the space outside the message bubble counts: a double click on the
 * bubble, its text, its author, its timestamp or one of its controls is left to
 * Teams.
 *
 * Teams' markup is not an API. The selectors below are the names the web app
 * renders today (`data-tid` values, which do not change with the page's
 * language), and the setting is off by default (chat.replyOnDoubleClick).
 */

const LOG_PREFIX = "[REPLY_ON_DOUBLE_CLICK]";

// The message bubble and the row that holds it. A short message's bubble is
// only as wide as its text, so the space beside it belongs to the row. Channel
// posts and replies have no quote action in Teams, so they are left alone.
const MESSAGE_SELECTOR = '[data-tid="chat-pane-message"]';
const ROW_SELECTOR =
  '[data-tid="chat-pane-item"], .fui-ChatMessage, .fui-ChatMyMessage';
// The message's own text, and the text beside it. A double click on either
// belongs to Teams, which selects a word.
const MESSAGE_CONTENT_SELECTOR = '[data-message-content], [id^="content-"]';
const MESSAGE_METADATA_SELECTOR =
  'time, [id^="timestamp-"], [id^="author-"], [data-tid="message-author-name"]';
const CONTROL_SELECTOR =
  'a, button, input, textarea, select, summary, label, [role="button"], [role="link"], ' +
  '[role="menuitem"], [role="checkbox"], [role="radio"], [role="tab"], [contenteditable="true"]';

const FLASH_MS = 1500;
const FLASH_ATTRIBUTE = "data-tfl-reply-flash";
const FLASH_STYLE_ID = "tfl-reply-on-double-click-style";

/**
 * Sends Teams' `q` shortcut, which replies with a quote to the message that
 * holds the focus, whether it was sent or received.
 * @param {Element} element
 */
function dispatchReplyShortcut(element) {
  for (const type of ["keydown", "keyup"]) {
    element.dispatchEvent(new KeyboardEvent(type, {
      bubbles: true,
      cancelable: true,
      composed: true,
      key: "q",
      code: "KeyQ",
      keyCode: 81,
      which: 81,
      view: window,
    }));
  }
}

class ReplyOnDoubleClick {
  #initialized = false;
  #listener = null;
  #mouseListener = null;
  #flashTimers = new WeakMap();
  #firstGesture = null;
  #pendingGesture = null;

  init(config) {
    // Idempotent: a second init must not install a second listener.
    if (this.#initialized) {
      return;
    }
    this.#initialized = true;

    if (config?.chat?.replyOnDoubleClick !== true) {
      return;
    }

    this.installFlashStyle();
    this.#mouseListener = (event) => this.handleMouseDown(event);
    this.#listener = (event) => this.handleDoubleClick(event);
    document.addEventListener("mousedown", this.#mouseListener, true);
    document.addEventListener("dblclick", this.#listener, true);
    console.debug(`${LOG_PREFIX} Enabled`);
  }

  stop() {
    if (this.#listener) {
      document.removeEventListener("dblclick", this.#listener, true);
    }
    if (this.#mouseListener) {
      document.removeEventListener("mousedown", this.#mouseListener, true);
    }
    this.#listener = null;
    this.#mouseListener = null;
    this.#firstGesture = null;
    this.#pendingGesture = null;
    this.#initialized = false;
  }

  handleMouseDown(event) {
    if (event.button !== 0) {
      return;
    }
    if (event.detail === 1) {
      this.#firstGesture = this.#gesture(event);
      this.#pendingGesture = null;
    } else if (event.detail === 2) {
      const gesture = this.#gesture(event);
      if (gesture && gesture.row === this.#firstGesture?.row
          && gesture.message === this.#firstGesture.message) {
        event.preventDefault();
        this.#pendingGesture = gesture;
      }
      this.#firstGesture = null;
    }
  }

  handleDoubleClick(event) {
    const pending = this.#pendingGesture;
    this.#pendingGesture = null;
    const gesture = this.#gesture(event);
    if (event.defaultPrevented || !pending || !gesture
        || pending.row !== gesture.row || pending.message !== gesture.message) {
      return false;
    }
    return this.replyTo(gesture.message, gesture.row);
  }

  #gesture(event) {
    const row = this.findRow(event.target);
    const message = row && this.findBubble(row);
    if (!message || this.leavesGestureToTeams(event.target)) {
      return null;
    }
    const rect = message.getBoundingClientRect();
    if (event.clientX >= rect.left && event.clientX <= rect.right
        && event.clientY >= rect.top && event.clientY <= rect.bottom) {
      return null;
    }
    return { row, message };
  }

  /**
   * The message row a click landed in, or null when it is not on a message.
   * @param {Element} target
   * @returns {Element|null}
   */
  findRow(target) {
    return target?.closest?.(ROW_SELECTOR) || null;
  }

  /**
   * The message bubble inside a row.
   * @param {Element} row
   * @returns {Element|null}
   */
  findBubble(row) {
    return row?.querySelector?.(MESSAGE_SELECTOR) || null;
  }

  /**
   * Whether Teams should keep this double click: anything on the message
   * bubble itself, which includes its text (word selection) and the padding
   * around it, its author and timestamp, and every control in the row.
   * @param {Element} target
   * @returns {boolean}
   */
  leavesGestureToTeams(target) {
    return Boolean(
      target?.closest?.(MESSAGE_SELECTOR)
      || target?.closest?.(MESSAGE_CONTENT_SELECTOR)
      || target?.closest?.(MESSAGE_METADATA_SELECTOR)
      || target?.closest?.(CONTROL_SELECTOR)
    );
  }

  /**
   * Flashes the message row, so the gesture is visibly registered.
   * @param {Element} row
   */
  flash(row) {
    this.installFlashStyle();
    // Restart the animation when the same row is double-clicked again, and
    // drop the previous cleanup so it cannot cut the new one short. Reading a
    // layout property flushes the removed attribute, so re-adding it starts
    // the animation again rather than continuing the old one.
    row.removeAttribute(FLASH_ATTRIBUTE);
    row.getBoundingClientRect();
    row.setAttribute(FLASH_ATTRIBUTE, "");
    clearTimeout(this.#flashTimers.get(row));
    this.#flashTimers.set(row, setTimeout(() => {
      this.#flashTimers.delete(row);
      row.removeAttribute(FLASH_ATTRIBUTE);
    }, FLASH_MS + 100));
  }

  installFlashStyle() {
    if (document.getElementById(FLASH_STYLE_ID)) {
      return;
    }
    const style = document.createElement("style");
    style.id = FLASH_STYLE_ID;
    style.textContent =
      `@keyframes tfl-reply-flash{0%{background-color:transparent}` +
      `18%{background-color:rgba(128,128,128,0.28)}100%{background-color:transparent}}` +
      `[${FLASH_ATTRIBUTE}]{animation:tfl-reply-flash ${FLASH_MS}ms ease-in-out 1!important}`;
    document.head.appendChild(style);
  }

  /**
   * Flashes the row and starts the reply for its message.
   * @param {Element} message - the message bubble
   * @param {Element} row - the row to flash
   * @returns {boolean} whether a reply was started
   */
  replyTo(message, row) {
    if (!this.#focusMessage(message, row)) {
      console.debug(`${LOG_PREFIX} The message did not take the focus, so no reply was started`);
      return false;
    }
    this.flash(row || message);
    dispatchReplyShortcut(message);
    return true;
  }

  /**
   * Gives the message the focus, so the shortcut reaches it rather than
   * whatever was focused before. The bubble takes it in the chat pane; the row
   * is the fallback when the bubble does not.
   * @param {Element} message
   * @param {Element} row
   * @returns {boolean} whether the message or its row now holds the focus
   */
  #focusMessage(message, row) {
    for (const candidate of [message, row]) {
      if (!candidate) {
        continue;
      }
      try {
        candidate.focus({ preventScroll: true });
      } catch {
        candidate.focus();
      }
      if (this.#holdsFocus(candidate)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Whether an element has the focus, or holds the element that has it.
   * @param {Element} element
   * @returns {boolean}
   */
  #holdsFocus(element) {
    const active = document.activeElement;
    return Boolean(active) && (active === element || element.contains(active));
  }
}

module.exports = new ReplyOnDoubleClick();
