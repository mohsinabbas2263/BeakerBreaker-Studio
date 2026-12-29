{{-- The panel's forms work only once Livewire has loaded. Until then a press of the button
     waits, and says so, instead of posting the form (and a password) to the page. --}}
<script>
    document.addEventListener('livewire:initialized', () => { window.panelReady = true; document.getElementById('panel-wait')?.remove(); });
    document.addEventListener('submit', (event) => {
        if (window.panelReady) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        if (document.getElementById('panel-wait')) return;
        const note = document.createElement('p');
        note.id = 'panel-wait';
        note.setAttribute('role', 'status');
        note.style.cssText = 'margin-top:1rem;text-align:center;font-size:.875rem;color:#b45309';
        note.textContent = 'The page is still loading. Try again in a few seconds.';
        event.target.append(note);
    }, true);
</script>
