import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// jsdom に実装がないもの
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false;
};

afterEach(() => {
  cleanup();
  window.location.hash = '';
});
