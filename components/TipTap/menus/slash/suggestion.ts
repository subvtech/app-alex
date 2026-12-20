import { VueRenderer } from '@tiptap/vue-3';
import tippy from 'tippy.js';

import CommandsList from './CommandsList.vue';

export default function (allowedBlocks: string[]) {
  return {
    items: () => {
      return [
        {
          divider: true,
          title: 'format',
        },
        {
          title: 'heading1',
          icon: 'mdi-format-header-1',
          command: ({ editor, range }) => {
            editor
              .chain()
              .focus()
              .deleteRange(range)
              .setNode('heading', { level: 1 })
              .run();
          },
        },
        {
          title: 'heading2',
          icon: 'mdi-format-header-2',
          command: ({ editor, range }) => {
            editor
              .chain()
              .focus()
              .deleteRange(range)
              .setNode('heading', { level: 2 })
              .run();
          },
        },
        {
          title: 'heading3',
          icon: 'mdi-format-header-3',
          command: ({ editor, range }) => {
            editor
              .chain()
              .focus()
              .deleteRange(range)
              .setNode('heading', { level: 3 })
              .run();
          },
        },
        {
          title: 'quote',
          icon: 'mdi-format-quote-close-outline',
          command: ({ editor, range }) => {
            editor.chain().focus().deleteRange(range).toggleBlockquote().run();
          },
        },
        {
          title: 'bulletList',
          icon: 'mdi-format-list-bulleted',
          command: ({ editor, range }) => {
            editor.chain().focus().deleteRange(range).toggleBulletList().run();
          },
        },
        {
          title: 'orderedList',
          icon: 'mdi-format-list-numbered',
          command: ({ editor, range }) => {
            editor.chain().focus().deleteRange(range).toggleOrderedList().run();
          },
        },
        {
          title: 'todoList',
          icon: 'mdi-format-list-checks',
          command: ({ editor, range }) => {
            editor.chain().focus().deleteRange(range).toggleTaskList().run();
          },
        },
        {
          title: 'codeBlock',
          icon: 'mdi-code-not-equal-variant',
          command: ({ editor, range }) => {
            editor.chain().focus().deleteRange(range).toggleCodeBlock().run();
          },
        },
        {
          divider: true,
          title: 'insert',
        },
        {
          title: 'attaches',
          icon: 'mdi-file-multiple',
          command: ({ editor, range }) => {
            editor
              .chain()
              .focus()
              .deleteRange(range)
              .insertContent({
                type: 'fileSet',
              })
              .run();
          },
        },
        {
          title: 'carousel',
          icon: 'mdi-view-carousel',
          command: ({ editor, range }) => {
            editor
              .chain()
              .focus()
              .deleteRange(range)
              .insertContent({
                type: 'carousel',
              })
              .run();
          },
        },
        {
          title: 'horizontalRule',
          icon: 'mdi-minus',
          command: ({ editor, range }) => {
            editor.chain().focus().deleteRange(range).setHorizontalRule().run();
          },
        },
        {
          title: 'table',
          icon: 'mdi-table',
          command: ({ editor, range }) => {
            editor
              .chain()
              .focus()
              .deleteRange(range)
              .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
              .run();
          },
        },
        {
          title: 'image',
          icon: 'mdi-image',
          command: ({ editor, range }) => {
            editor
              .chain()
              .focus()
              .deleteRange(range)
              .insertContent({
                type: 'mediaUpload',
                attrs: {
                  format: 'image',
                },
              })
              .run();
          },
        },
        {
          title: 'video',
          icon: 'mdi-movie-play',
          command: ({ editor, range }) => {
            editor
              .chain()
              .focus()
              .deleteRange(range)
              .insertContent({
                type: 'mediaUpload',
                attrs: {
                  format: 'video',
                },
              })
              .run();
          },
        },
        {
          title: 'offlineVideo',
          icon: 'mdi-youtube',
          command: ({ editor, range }) => {
            const id =
              typeof crypto !== 'undefined' && 'randomUUID' in crypto
                ? crypto.randomUUID()
                : `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
            editor
              .chain()
              .focus()
              .deleteRange(range)
              .insertContent({
                type: 'offlineVideo',
                attrs: {
                  id,
                  offline: false,
                  status: 'idle',
                },
              })
              .run();
          },
        },
        {
          title: 'link',
          icon: 'mdi-link',
          command: ({ editor, range }) => {
            editor
              .chain()
              .focus()
              .deleteRange(range)
              .insertContent({
                type: 'bookmark',
              })
              .run();
          },
        },
      ]
        .filter((item) => {
          if (allowedBlocks.length === 0) {
            return true;
          }
          return allowedBlocks.includes(item.title);
        })
        .slice(0, 20);
    },
    render: () => {
      let component;
      let popup;

      return {
        onStart: (props) => {
          component = new VueRenderer(CommandsList, {
            props,
            editor: props.editor,
          });

          if (!props.clientRect) {
            return;
          }

          popup = tippy('body', {
            getReferenceClientRect: props.clientRect,
            appendTo: () => document.body,
            content: component.element,
            showOnCreate: true,
            interactive: true,
            trigger: 'manual',
            placement: 'bottom-start',
            theme: 'transparent',
          });
        },

        onUpdate(props) {
          component.updateProps(props);

          if (!props.clientRect) {
            return;
          }

          popup[0].setProps({
            getReferenceClientRect: props.clientRect,
          });
        },

        onKeyDown(props) {
          if (props.event.key === 'Escape') {
            popup[0].hide();

            return true;
          }

          return component.ref?.onKeyDown(props);
        },

        onExit() {
          popup[0].destroy();
          component.destroy();
        },
      };
    },
  };
}
