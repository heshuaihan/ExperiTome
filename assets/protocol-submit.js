(() => {
  'use strict';

  const issuePage = 'https://github.com/heshuaihan/ExperiTome/issues/new';
  const form = document.getElementById('protocol-submission');
  if (!form) return;
  const element = id => document.getElementById('submission-' + id);
  const preview = element('preview');
  const hints = {
    '新方法': '写明适用样品、编号步骤和判断终点。已有完整文档时，可先写方法摘要，在 GitHub 创建前附上文件。',
    '修订现有方法': '注明现有条目、版本或步骤，写出建议改为的内容以及依据。',
    '使用经验': '注明使用的条目、样品、实际条件、观察结果和适用范围。'
  };

  function readDraft() {
    const fields = new FormData(form);
    const value = key => String(fields.get(key) || '').trim();
    const title = value('title');
    const subject = '[ExperiProtocol 投稿] ' + value('kind') + (title ? ' · ' + title : '');
    const sections = [
      ['投稿类型', value('kind')],
      ['方法依据', value('basis')],
      ['方法或修订内容', value('method')],
      ['来源或相关条目', value('source')],
      ['署名', value('credit')]
    ];
    const body = sections.filter(([, content]) => content).map(([heading, content]) => '## ' + heading + '\n\n' + content).join('\n\n');
    return { subject, body, markdown: '# ' + subject + '\n\n' + body + '\n' };
  }

  function prepareLink(draft) {
    const url = new URL(issuePage);
    url.searchParams.set('title', draft.subject);
    url.searchParams.set('body', draft.body);
    // Limit the encoded URL, not the text: one Chinese character can occupy nine URL characters.
    const needsPaste = url.href.length > 1900;
    if (needsPaste) url.searchParams.delete('body');
    return { url, needsPaste };
  }

  const status = text => { element('status').textContent = text; };
  form.hidden = false;
  form.addEventListener('input', () => {
    preview.hidden = true;
    status('');
    element('method').setCustomValidity('');
    element('title').setCustomValidity('');
  });
  element('kind').addEventListener('change', () => { element('hint').textContent = hints[element('kind').value]; });

  form.addEventListener('submit', event => {
    event.preventDefault();
    for (const name of ['title', 'method']) {
      const field = element(name);
      field.setCustomValidity(field.value.trim() ? '' : '请填写这一项。');
    }
    if (!form.reportValidity()) return;
    const draft = readDraft();
    const { url, needsPaste } = prepareLink(draft);
    element('preview-title').textContent = draft.subject;
    element('body').textContent = draft.body;
    element('github').href = url.href;
    element('next').textContent = needsPaste
      ? '篇幅较长，GitHub 将预填标题。请点「复制投稿正文」，在 GitHub 正文框粘贴全文，或下载 Markdown 草稿作为附件。在 GitHub 点 Create 后即生成公开编号。'
      : '下一页会带上标题和完整正文。如需附上方法文件，可以在 GitHub 正文框中添加，再点 Create 创建公开投稿。';
    preview.hidden = false;
    element('preview-heading').focus();
    status('');
  });

  element('download').addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([readDraft().markdown], { type: 'text/markdown;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'experiprotocol-submission.md';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    status('已生成本地 Markdown 草稿。');
  });

  element('copy').addEventListener('click', async () => {
    const body = element('body');
    try {
      await navigator.clipboard.writeText(body.textContent);
      status('已复制投稿正文，可在 GitHub 粘贴。');
    } catch {
      const range = document.createRange();
      range.selectNodeContents(body);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      status('已选中预览正文，请使用浏览器的复制命令。');
    }
  });
})();
