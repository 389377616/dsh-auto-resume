// dsh-auto-resume 浏览器半身：
//   设置里注册「自动续跑」分区 —— 读取 host 半边暴露的同源路由
//   /auto-resume/config（GET 读 / POST 写），改完热生效，无需重启 dsh。
window.__ModuleLoader__.load({
  id: 'dsh-auto-resume',
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;

    module.exports = {
      name: 'dsh-auto-resume',
      inject: ['slots'],
      apply: function (ctx) {
        try {
          const React = require('react')
          ctx.slots.inject('settings.section', () =>
            ctx.slots.register(
              {
                name: 'settings.section',
                id: 'auto-resume',
                order: 70,
                label: () => '自动续跑',
              },
              () => React.createElement(Panel),
            ),
          )
        } catch (e) { /* 宿主无 slots 就只剩 host 半边功能 */ }
      },
    };

    const CONFIG_URL = '/auto-resume/config'

    function readConfig() {
      return fetch(CONFIG_URL, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status))))
        .then((data) => (data && data.ok === true ? data.config : Promise.reject(new Error('bad payload'))))
    }

    function writeConfig(patch) {
      return fetch(CONFIG_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(patch),
      })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status))))
        .then((data) => (data && data.ok === true ? data.config : Promise.reject(new Error(data?.error || 'bad payload'))))
    }

    function strList(value) {
      return String(value ?? '')
        .split(/[,\n]/)
        .map((s) => s.trim())
        .filter(Boolean)
    }

    function toComma(value) {
      return Array.isArray(value) ? value.join(', ') : ''
    }

    function Panel() {
      const [config, setConfig] = React.useState(null)
      const [error, setError] = React.useState('')
      const [saving, setSaving] = React.useState(false)
      const [saved, setSaved] = React.useState(false)

      React.useEffect(() => {
        readConfig()
          .then(setConfig)
          .catch((e) => setError(String(e.message || e)))
      }, [])

      const update = (patch) => {
        setConfig((prev) => (prev === null ? prev : { ...prev, ...patch }))
        setSaved(false)
      }

      const save = () => {
        if (config === null) return
        setSaving(true)
        setError('')
        const patch = {
          maxSameStepRetries: Number(config.maxSameStepRetries) || 0,
          baseDelayMs: Number(config.baseDelayMs) || 0,
          maxDelayMs: Number(config.maxDelayMs) || 0,
          autoContinue: config.autoContinue === true,
          maxAutoContinues: Number(config.maxAutoContinues) || 0,
          continueDelayMs: Number(config.continueDelayMs) || 0,
          transientCodes: strList(config.transientCodes),
          permanentHints: strList(config.permanentHints),
        }
        writeConfig(patch)
          .then((next) => {
            setConfig(next)
            setSaving(false)
            setSaved(true)
          })
          .catch((e) => {
            setSaving(false)
            setError(String(e.message || e))
          })
      }

      if (config === null && error === '') {
        return React.createElement('div', { className: 'dsh-auto-resume-panel' }, '读取配置中…')
      }

      const Text = ({ value, key, placeholder }) =>
        React.createElement('input', {
          className: 'dsh-auto-resume-input',
          type: 'number',
          value: String(value ?? ''),
          placeholder,
          onChange: (e) => update({ [key]: Number(e.target.value) }),
        })

      return React.createElement(
        'div',
        { className: 'dsh-auto-resume-panel' },
        error !== '' && React.createElement('div', { className: 'dsh-auto-resume-error' }, String(error)),
        config === null
          ? React.createElement('div', null, '配置读取失败（host 半边未注册路由？）')
          : React.createElement(
              'div',
              null,
              React.createElement(
                'div',
                { className: 'dsh-auto-resume-row' },
                React.createElement('label', { className: 'dsh-auto-resume-label' }, '同轮原地重试次数'),
                React.createElement(Text, { value: config.maxSameStepRetries, onChange: null, placeholder: 'maxSameStepRetries' }),
              ),
              React.createElement(
                'div',
                { className: 'dsh-auto-resume-row' },
                React.createElement('label', { className: 'dsh-auto-resume-label' }, '自动续跑（重试耗尽后自动发续跑指令，加一轮）'),
                React.createElement('input', {
                  className: 'dsh-auto-resume-check',
                  type: 'checkbox',
                  checked: config.autoContinue === true,
                  onChange: (e) => update({ autoContinue: e.target.checked }),
                }),
              ),
              React.createElement(
                'div',
                { className: 'dsh-auto-resume-row' },
                React.createElement('label', { className: 'dsh-auto-resume-label' }, '自动续跑次数上限'),
                React.createElement(Text, { value: config.maxAutoContinues, onChange: null, placeholder: 'maxAutoContinues' }),
              ),
              React.createElement(
                'div',
                { className: 'dsh-auto-resume-row' },
                React.createElement('label', { className: 'dsh-auto-resume-label' }, '续跑指令延迟（毫秒）'),
                React.createElement(Text, { value: config.continueDelayMs, onChange: null, placeholder: 'continueDelayMs' }),
              ),
              React.createElement(
                'div',
                { className: 'dsh-auto-resume-row' },
                React.createElement('label', { className: 'dsh-auto-resume-label' }, '退避基数 / 上限（毫秒）'),
                React.createElement(Text, { value: config.baseDelayMs, onChange: null, placeholder: 'baseDelayMs' }),
                React.createElement(Text, { value: config.maxDelayMs, onChange: null, placeholder: 'maxDelayMs' }),
              ),
              React.createElement(
                'div',
                { className: 'dsh-auto-resume-row' },
                React.createElement('label', { className: 'dsh-auto-resume-label' }, '临时失败码（逗号分隔）'),
                React.createElement('textarea', {
                  className: 'dsh-auto-resume-area',
                  value: toComma(config.transientCodes),
                  onChange: (e) => update({ transientCodes: strList(e.target.value) }),
                }),
              ),
              React.createElement(
                'div',
                { className: 'dsh-auto-resume-row' },
                React.createElement('label', { className: 'dsh-auto-resume-label' }, '永久失败措辞（逗号分隔，命中即停等手动介入）'),
                React.createElement('textarea', {
                  className: 'dsh-auto-resume-area',
                  value: toComma(config.permanentHints),
                  onChange: (e) => update({ permanentHints: strList(e.target.value) }),
                }),
              ),
              React.createElement(
                'div',
                { className: 'dsh-auto-resume-actions' },
                React.createElement(
                  'button',
                  {
                    className: 'dsh-auto-resume-save',
                    onClick: save,
                    disabled: saving || config === null,
                  },
                  saving ? '保存中…' : '保存（热生效，无需重启）',
                ),
                saved && React.createElement('span', { className: 'dsh-auto-resume-saved' }, '已保存'),
              ),
            ),
      )
    }
  },
})
