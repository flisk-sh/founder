import {describe, expect, test} from 'bun:test';
import BusinessLoadState from '../web/src/BusinessLoadState.jsx';

function elements(node, found = []) {
  if (Array.isArray(node)) {
    for (const child of node) elements(child, found);
  } else if (node && typeof node === 'object') {
    if (node.props) {
      found.push(node);
      elements(node.props.children, found);
    }
  }
  return found;
}

function textContent(node) {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textContent).join('');
  return node?.props ? textContent(node.props.children) : '';
}

describe('business loading view', () => {
  test('shows the exact loading label', () => {
    const view = BusinessLoadState({loading: true});
    expect(textContent(view)).toContain('Loading business information...');
  });

  test('shows a friendly error and wires Retry and Back to dashboard actions', () => {
    let retried = false, navigatedBack = false;
    const view = BusinessLoadState({
      loading: false,
      error: "We couldn't find this business. It may have been removed or you may not have access.",
      onRetry: () => { retried = true; },
      onBack: () => { navigatedBack = true; },
    });
    const nodes = elements(view);
    const retry = nodes.find((node) => node.props.label === 'Retry');
    const back = nodes.find((node) => node.props.label === 'Back to dashboard');

    expect(nodes.some((node) => node.props.title === 'Unable to load this business')).toBe(true);
    expect(textContent(view)).toContain("We couldn't find this business. It may have been removed or you may not have access.");
    expect(retry).toBeTruthy();
    expect(back).toBeTruthy();
    retry.props.onClick();
    back.props.onClick();
    expect(retried).toBe(true);
    expect(navigatedBack).toBe(true);
  });
});
