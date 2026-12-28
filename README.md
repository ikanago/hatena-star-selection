# hatena-star-selection

はてなブログの記事で文字を選ぶと、その場に「★ スターをつける」ボタンが出るブラウザ拡張。押すと、選んだ文字を引用したスターがその記事につく。

## 入れ方

### Chrome

`chrome://extensions` でデベロッパーモードをオンにし、「パッケージ化されていない拡張機能を読み込む」でこのディレクトリを選ぶ。再起動しても残る。

### Zen

1. xpi を作る

   ```sh
   mkdir -p dist && rm -f dist/hatena-star-selection.xpi
   zip -rX dist/hatena-star-selection.xpi manifest.json src -x '*.DS_Store'
   ```

2. `about:config` で `xpinstall.signatures.required` を `false` にする
3. `about:addons` の歯車から「ファイルからアドオンをインストール」で xpi を選ぶ

2 の設定は、ほかの未署名アドオンも入れられるようにするものなので注意。

### Firefox

通常版は未署名のアドオンを常駐させられない。`about:debugging#/runtime/this-firefox` から一時的に読み込むか、[AMO](https://addons.mozilla.org/developers/) で署名した xpi を使う。

はてなにログインしておくこと。

## 仕組み

- `src/content.js`: 選択範囲を見てボタンを出す。スターをつける先は、記事内の `data-hatena-star-url` から取る
- `src/background.js`: 本家のウィジェットと同じ `s.hatena.ne.jp` の API を呼ぶ。公開仕様ではないので、はてな側の変更で動かなくなることがある
- つけたあとは `hatena:star:requestreload` イベントで本家のウィジェットに読み直させる

引用は本家と同じく先頭 200 字まで。

独自ドメインのブログでも動くように `*://*/entry/*` を対象にしている。はてなのスター欄がないページでは何も出ない。独自ドメインのトップページは対象外。

## ライセンス

[MIT](LICENSE)
